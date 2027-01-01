import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react';
import { lazyWithRetry as lazy } from './lib/lazyWithRetry';
import {
  UserProfile,
  SavedProductRecord,
  CraftCategory,
  NotificationItem,
  isUserAdmin,
  AdminAnnouncement,
  WorkshopMessageReceipt,
  ThemeMode,
} from './types';
import { supabase } from './lib/supabase';
import {
  getCurrentWorkshopFromSupabase,
  getArabicSupabaseError,
  updateWorkshopProfileInSupabase,
} from './db/supabaseService';
import { flushProductSync, startProductSync, getCurrentWorkshopId, getCachedCurrentWorkshopId } from './db/productsCloud';
import {
  fetchMemberPersonalProfile,
  getCachedMemberPersonalProfile,
} from './db/memberProfileService';
import {
  ADMIN_ROLES_UPDATED_EVENT,
  isEmailActiveAdmin,
  syncMyAdminRoleFromServer,
} from './lib/adminRoles';
import { tenantStorage } from './db/dexieDB';
import {
  playPostaNotificationSound,
  playNewOrderAlarmSound,
  playUrgentNotificationSound,
  unlockAudioEngine,
} from './lib/sounds';
import { installGlobalAntiSwipeGuard } from './lib/antiSwipeGuard';
import { startQuietBackgroundSync, hydrateWorkshopIntoDexie } from './services/periodicQuietSync';
import { syncPlatformSettingsFromCloud } from './services/marketplaceCartService';
import { getStoredLandingCmsConfig, syncBrandFaviconFromCms } from './types/landingCms';
import { useFeatureFlags } from './types/featureFlags';
import { useUiLayoutConfig } from './types/uiLayoutConfig';
import {
  getPathForView,
  resolveViewFromPath,
  resolveAuthRoute,
  navigateCleanPath,
  buildAuthUrl,
} from './lib/appRoutes';
import {
  fetchSupplierOrders,
  getCurrentSupplierFromSupabase,
  updateSupplierStoreConfig,
} from './db/supplierService';
import { getLocalWorkshopStoreLayout, saveWorkshopStoreLayout } from './db/marketplaceCloud';
import { resolveStorefrontTheme } from './lib/storefrontThemes';
import { getMainSectionForCraft } from './registry/craftsRegistry';
import type { StructuredCalculatorExport } from './components/ai/FalconAIAgent';
import type { ExecutiveTab } from './components/admin/AdminDashboard';
import type { GlobalSearchDataCache } from './components/search/GlobalSearchModal';
import { purgeExpiredImageArchives } from './services/imageRollbackService';
import {
  getLockedTerminalConfig,
  KIOSK_LOCK_CHANGED_EVENT,
} from './db/supplierErpService';
import { LockedTerminalConfig } from './types/supplierErp';
import {
  registerServiceWorker,
  subscribeToWebPush,
  unsubscribeFromWebPush,
  checkAndDispatchEquipmentMaintenanceAlerts,
  dispatchArtisanNotification,
  notifyNewOrder,
  notifyNewMessage,
} from './lib/pushNotifications';
import { checkAndTriggerProactiveBrowserNotifications } from './lib/browserNotifications';
import { initOfflineSyncListeners, flushOfflineMutations } from './db/offlineMutationQueue';

// Core Shell Components (eager)
import { Navbar } from './components/layout/Navbar';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';

// Lazy-loaded Views, Gateways & Dashboards
const ClientPublicPortalView = lazy(() =>
  import('./components/client/ClientPublicPortalView').then((m) => ({
    default: m.ClientPublicPortalView,
  }))
);
const AboutUsPage = lazy(() =>
  import('./components/landing/AboutUsPage').then((m) => ({
    default: m.AboutUsPage,
  }))
);
const AccessGate = lazy(() =>
  import('./components/gate/AccessGate').then((m) => ({ default: m.AccessGate }))
);
const MessagesHubModal = lazy(() =>
  import('./components/messages/MessagesHubModal').then((m) => ({ default: m.MessagesHubModal }))
);
const SidebarDrawer = lazy(() =>
  import('./components/layout/SidebarDrawer').then((m) => ({ default: m.SidebarDrawer }))
);
const WorkshopHomeScreen = lazy(() =>
  import('./components/home/WorkshopHomeScreen').then((m) => ({ default: m.WorkshopHomeScreen }))
);
const ArtisanExecutiveBriefView = lazy(() =>
  import('./components/home/ArtisanExecutiveBriefView').then((m) => ({
    default: m.ArtisanExecutiveBriefView,
  }))
);
const ProductionCalculator = lazy(() =>
  import('./components/calculator/ProductionCalculator').then((m) => ({
    default: m.ProductionCalculator,
  }))
);
const ProductArchive = lazy(() =>
  import('./components/archive/ProductArchive').then((m) => ({ default: m.ProductArchive }))
);
const WorkshopCatalog = lazy(() =>
  import('./components/catalog/WorkshopCatalog').then((m) => ({ default: m.WorkshopCatalog }))
);
const MaterialsView = lazy(() =>
  import('./components/materials/MaterialsView').then((m) => ({ default: m.MaterialsView }))
);
const SuppliersView = lazy(() =>
  import('./components/suppliers/SuppliersView').then((m) => ({ default: m.SuppliersView }))
);
const CustomersView = lazy(() =>
  import('./components/customers/CustomersView').then((m) => ({ default: m.CustomersView }))
);
const SalesOrdersView = lazy(() =>
  import('./components/sales/SalesOrdersView').then((m) => ({ default: m.SalesOrdersView }))
);
const InvoicesView = lazy(() =>
  import('./components/invoices/InvoicesView').then((m) => ({ default: m.InvoicesView }))
);
const WorkOrdersView = lazy(() =>
  import('./components/workOrders/WorkOrdersView').then((m) => ({ default: m.WorkOrdersView }))
);
const TreasuriesView = lazy(() =>
  import('./components/treasuries/TreasuriesView').then((m) => ({ default: m.TreasuriesView }))
);
const FixedAssetsView = lazy(() =>
  import('./components/assets/FixedAssetsView').then((m) => ({ default: m.FixedAssetsView }))
);
const HRWorkforceModule = lazy(() =>
  import('./components/hr/HRWorkforceModule').then((m) => ({ default: m.HRWorkforceModule }))
);
const SaaSReportsAnalyticsView = lazy(() =>
  import('./components/reports/SaaSReportsAnalyticsView').then((m) => ({
    default: m.SaaSReportsAnalyticsView,
  }))
);
const FalconAIAgent = lazy(() =>
  import('./components/ai/FalconAIAgent').then((m) => ({ default: m.FalconAIAgent }))
);
const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const PurchasesView = lazy(() =>
  import('./components/purchases/PurchasesView').then((m) => ({ default: m.PurchasesView }))
);
const AccountsView = lazy(() =>
  import('./components/accounting/AccountsView').then((m) => ({ default: m.AccountsView }))
);
const AuthGateway = lazy(() =>
  import('./components/auth/AuthGateway').then((m) => ({ default: m.AuthGateway }))
);
const ResetPasswordScreen = lazy(() =>
  import('./components/auth/ResetPasswordScreen').then((m) => ({
    default: m.ResetPasswordScreen,
  }))
);
const CompleteWorkshopScreen = lazy(() =>
  import('./components/auth/CompleteWorkshopScreen').then((m) => ({
    default: m.CompleteWorkshopScreen,
  }))
);
const LandingPage = lazy(() =>
  import('./components/landing/LandingPage').then((m) => ({ default: m.LandingPage }))
);

// Lazy-loaded Modals & Drawers
const AlShamsJewel = lazy(() =>
  import('./components/common/AlShamsJewel').then((m) => ({ default: m.AlShamsJewel }))
);
import type {
  JewelNotificationCategory,
  JewelNotificationSummary,
} from './lib/shamsNativeBridge';
const GlobalSearchModal = lazy(() =>
  import('./components/search/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }))
);
const UnifiedAlertsModal = lazy(() =>
  import('./components/notifications/UnifiedAlertsModal').then((m) => ({
    default: m.UnifiedAlertsModal,
  }))
);
const ProfileSettingsModal = lazy(() =>
  import('./components/profile/ProfileSettingsModal').then((m) => ({
    default: m.ProfileSettingsModal,
  }))
);
const CraftsSelectorModal = lazy(() =>
  import('./components/onboarding/CraftsSelectorModal').then((m) => ({
    default: m.CraftsSelectorModal,
  }))
);
const UserGuideModal = lazy(() =>
  import('./components/guide/UserGuideModal').then((m) => ({ default: m.UserGuideModal }))
);
const CloudMigrationModal = lazy(() =>
  import('./components/migration/CloudMigrationModal').then((m) => ({
    default: m.CloudMigrationModal,
  }))
);
const AdminSyncCenterModal = lazy(() =>
  import('./components/admin/AdminSyncCenterModal').then((m) => ({
    default: m.AdminSyncCenterModal,
  }))
);
const SupportModal = lazy(() =>
  import('./components/support/SupportModal').then((m) => ({ default: m.SupportModal }))
);
const InteractiveTourModal = lazy(() =>
  import('./components/tour/InteractiveTourModal').then((m) => ({
    default: m.InteractiveTourModal,
  }))
);
const ExchangeRatesModal = lazy(() =>
  import('./components/currency/ExchangeRatesModal').then((m) => ({
    default: m.ExchangeRatesModal,
  }))
);
const InventoryLedgerModal = lazy(() =>
  import('./components/inventory/InventoryLedgerModal').then((m) => ({
    default: m.InventoryLedgerModal,
  }))
);
const MaterialsInventoryModal = lazy(() =>
  import('./components/inventory/MaterialsInventoryModal').then((m) => ({
    default: m.MaterialsInventoryModal,
  }))
);
const ProductsInventoryModal = lazy(() =>
  import('./components/inventory/ProductsInventoryModal').then((m) => ({
    default: m.ProductsInventoryModal,
  }))
);
const StartWorkshopGuidePage = lazy(() =>
  import('./components/home/WorkshopGuidancePage').then((m) => ({
    default: m.StartWorkshopGuidePage,
  }))
);
const DailyRoutineGuidePage = lazy(() =>
  import('./components/home/WorkshopGuidancePage').then((m) => ({
    default: m.DailyRoutineGuidePage,
  }))
);
const AdminExpensesModal = lazy(() =>
  import('./components/adminCosts/AdminExpensesModal').then((m) => ({
    default: m.AdminExpensesModal,
  }))
);
const WhatsAppQuoteDrawer = lazy(() =>
  import('./components/sharing/WhatsAppQuoteDrawer').then((m) => ({
    default: m.WhatsAppQuoteDrawer,
  }))
);
const UnifiedNewMaterialModal = lazy(() =>
  import('./components/materials/UnifiedNewMaterialModal').then((m) => ({
    default: m.UnifiedNewMaterialModal,
  }))
);
const NewClientModal = lazy(() =>
  import('./components/modals/CreationModals').then((m) => ({ default: m.NewClientModal }))
);
const NewSupplierModal = lazy(() =>
  import('./components/modals/CreationModals').then((m) => ({ default: m.NewSupplierModal }))
);
const NewEmployeeModal = lazy(() =>
  import('./components/modals/CreationModals').then((m) => ({ default: m.NewEmployeeModal }))
);

// Lazy-loaded Assistants, Marketplaces & Supplier Views
const ShamousaChatWidget = lazy(() =>
  import('./components/ai/ShamousaChatWidget').then((m) => ({ default: m.ShamousaChatWidget }))
);
const UnifiedAICommandCenter = lazy(() =>
  import('./components/ai/UnifiedAICommandCenter').then((m) => ({
    default: m.UnifiedAICommandCenter,
  }))
);
const MarketplaceView = lazy(() =>
  import('./components/marketplace/MarketplaceView').then((m) => ({ default: m.MarketplaceView }))
);
const ArtisanStorefrontModal = lazy(() =>
  import('./components/store/ArtisanStorefrontModal').then((m) => ({
    default: m.ArtisanStorefrontModal,
  }))
);
const PublicStorefrontView = lazy(() =>
  import('./components/store/PublicStorefrontView').then((m) => ({
    default: m.PublicStorefrontView,
  }))
);
const PublicProductLandingView = lazy(() =>
  import('./components/store/PublicProductLandingView').then((m) => ({
    default: m.PublicProductLandingView,
  }))
);
const FamilyCommunityView = lazy(() =>
  import('./components/family/FamilyCommunityView').then((m) => ({
    default: m.FamilyCommunityView,
  }))
);
const MySubscriptionsPage = lazy(() =>
  import('./components/subscriptions/MySubscriptionsPage').then((m) => ({
    default: m.MySubscriptionsPage,
  }))
);
const FreePublicPricingCalculatorPage = lazy(() =>
  import('./components/landing/FreePublicPricingCalculatorPage').then((m) => ({
    default: m.FreePublicPricingCalculatorPage,
  }))
);
const PackageFunnelLandingPage = lazy(() =>
  import('./components/landing/PackageFunnelLandingPage').then((m) => ({
    default: m.PackageFunnelLandingPage,
  }))
);
const PackageSelectionOnboardingModal = lazy(() =>
  import('./components/subscriptions/MySubscriptionsPage').then((m) => ({
    default: m.PackageSelectionOnboardingModal,
  }))
);
import {
  SubscriptionPackageId,
  getStoredUserSubscription,
  saveUserSubscription,
  syncUserSubscriptionAndData,
  useUserSubscription,
  shouldPromptExistingUserForPackages,
  isShamousaUnlockedBySubscription,
  isSakrUnlockedBySubscription,
  shouldShowShamousaUi,
} from './types/subscriptions';
import {
  captureReferralCodeFromCurrentUrl,
  consumePendingFunnelSignupIntent,
  getPackageFunnelBySlug,
  STANDALONE_FUNNELS_CATALOG,
} from './data/packageFunnels';
import { trackAnalyticsEvent } from './services/analyticsTrackingService';
const SupplierHomeScreen = lazy(() =>
  import('./components/supplier/SupplierHomeScreen').then((m) => ({
    default: m.SupplierHomeScreen,
  }))
);
const SupplierCatalogView = lazy(() =>
  import('./components/supplier/SupplierCatalogView').then((m) => ({
    default: m.SupplierCatalogView,
  }))
);
const SupplierOrdersView = lazy(() =>
  import('./components/supplier/SupplierOrdersView').then((m) => ({
    default: m.SupplierOrdersView,
  }))
);
const SupplierCustomersView = lazy(() =>
  import('./components/supplier/SupplierCustomersView').then((m) => ({
    default: m.SupplierCustomersView,
  }))
);
const SupplierFinanceView = lazy(() =>
  import('./components/supplier/SupplierFinanceView').then((m) => ({
    default: m.SupplierFinanceView,
  }))
);
const SupplierStorefrontModal = lazy(() =>
  import('./components/supplier/SupplierStorefrontModal').then((m) => ({
    default: m.SupplierStorefrontModal,
  }))
);
const SuppliersMarketView = lazy(() =>
  import('./components/supplier/SuppliersMarketView').then((m) => ({
    default: m.SuppliersMarketView,
  }))
);
const SupplierPublicStoreView = lazy(() =>
  import('./components/supplier/SupplierPublicStoreView').then((m) => ({
    default: m.SupplierPublicStoreView,
  }))
);
const LiveStorefrontStudioPage = lazy(() =>
  import('./components/store/LiveStorefrontStudioPage').then((m) => ({
    default: m.LiveStorefrontStudioPage,
  }))
);
const UnifiedThemeStoreModal = lazy(() =>
  import('./components/themes/UnifiedThemeStoreModal').then((m) => ({
    default: m.UnifiedThemeStoreModal,
  }))
);
const SupplierErpHubView = lazy(() =>
  import('./components/supplier/SupplierErpHubView').then((m) => ({
    default: m.SupplierErpHubView,
  }))
);
const SupplierPosView = lazy(() =>
  import('./components/supplier/SupplierPosView').then((m) => ({ default: m.SupplierPosView }))
);
const SupplierBranchesWarehouseView = lazy(() =>
  import('./components/supplier/SupplierBranchesWarehouseView').then((m) => ({
    default: m.SupplierBranchesWarehouseView,
  }))
);
const SupplierHrTerminalView = lazy(() =>
  import('./components/supplier/SupplierHrTerminalView').then((m) => ({
    default: m.SupplierHrTerminalView,
  }))
);
const SupplierExecutiveBriefView = lazy(() =>
  import('./components/supplier/SupplierExecutiveBriefView').then((m) => ({
    default: m.SupplierExecutiveBriefView,
  }))
);
const LockedTerminalShell = lazy(() =>
  import('./components/supplier/LockedTerminalShell').then((m) => ({
    default: m.LockedTerminalShell,
  }))
);
const MemberPersonalProfileView = lazy(() =>
  import('./components/profile/MemberPersonalProfileView').then((m) => ({
    default: m.MemberPersonalProfileView,
  }))
);
const PermissionsOnboardingModal = lazy(() =>
  import('./components/permissions/PermissionsOnboardingModal').then((m) => ({
    default: m.PermissionsOnboardingModal,
  }))
);

const SlowLoadRecoveryControls: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [showEscape, setShowEscape] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowEscape(true), 7000);
    return () => window.clearTimeout(timer);
  }, []);

  if (!showEscape) return null;

  return (
    <div className={`flex flex-col items-center gap-2.5 text-center animate-fade-in ${compact ? 'mt-2' : 'mt-4'}`}>
      <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] max-w-xs">
        يبدو أن الاتصال بطيء أو يحتاج لتحديث سريع لفتح الشاشة.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
        >
          تحديث وإعادة المحاولة
        </button>
        <button
          type="button"
          onClick={() => {
            window.location.href = '/';
          }}
          className="px-4 py-2 rounded-xl bg-[#E2DDD2] dark:bg-[#1E293B] hover:bg-[#D4CCBC] dark:hover:bg-[#334155] text-[#0C1427] dark:text-[#F7F3EA] text-xs font-bold transition-colors cursor-pointer"
        >
          العودة للرئيسية
        </button>
      </div>
    </div>
  );
};

const AppScreenFallback: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#F2ECE1] dark:bg-[#060B18] text-[#0C1427] dark:text-[#F7F3EA] font-sans px-4" dir="rtl">
    <div className="flex flex-col items-center gap-3">
      <div className="w-10 h-10 border-4 border-[#EA580C] border-t-transparent rounded-full animate-spin" />
      <p className="text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">جاري التحميل...</p>
      <SlowLoadRecoveryControls />
    </div>
  </div>
);

const ViewFallback: React.FC = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 space-y-3" dir="rtl">
    <div className="w-10 h-10 border-4 border-[#D4CCBC] dark:border-[#22355E] border-t-[#EA580C] rounded-full animate-spin" />
    <p className="text-xs font-bold text-[#475569] dark:text-[#CBD5E1]">جاري فتح الشاشة...</p>
    <SlowLoadRecoveryControls compact />
  </div>
);

import {
  getStoredArtisanStoreConfig,
  saveStoredArtisanStoreConfig,
  saveArtisanStoreConfigCloud,
} from './types/artisanStoreBuilder';
import {
  StorefrontThemeId,
  normalizeStorefrontThemeId,
} from './lib/storefrontThemes';

// Icons for the sub-page navigation bar
import { ArrowRight, CheckCircle2, ExternalLink, Home, ShoppingBag, X } from 'lucide-react';

export type ActiveView =
  | 'home'
  | 'calculator'
  | 'archive'
  | 'catalog'
  | 'materials'
  | 'purchases'
  | 'suppliers'
  | 'suppliers_market'
  | 'customers'
  | 'sales'
  | 'invoices'
  | 'work_orders'
  | 'treasuries'
  | 'accounts'
  | 'fixed_assets'
  | 'hr'
  | 'reports'
  | 'ai_agent'
  | 'admin'
  | 'appeals'
  | 'messaging'
  | 'marketplace'
  | 'family'
  | 'supplier_catalog'
  | 'supplier_orders'
  | 'supplier_customers'
  | 'supplier_finance'
  | 'supplier_store'
  | 'supplier_erp_hub'
  | 'supplier_pos'
  | 'supplier_warehouse_erp'
  | 'supplier_hr_terminal'
  | 'personal_profile'
  | 'executive_brief'
  | 'supplier_executive_brief'
  | 'guide_start'
  | 'guide_daily'
  | 'inventory_materials'
  | 'inventory_audit'
  | 'finished_products'
  | 'my_store'
  | 'my_store_studio'
  | 'my_orders'
  | 'my_subscriptions';

const processedRecoveryTokens = new Set<string>();

function isJwtRecoverySession(session: any): boolean {
  try {
    const token = session?.access_token;
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length < 2) return false;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const payload = JSON.parse(atob(b64 + pad));
    if (Array.isArray(payload?.amr)) {
      return payload.amr.some(
        (item: any) => String(item?.method || '').toLowerCase() === 'recovery'
      );
    }
  } catch {}
  return false;
}

const VIEW_TITLES: Record<ActiveView, string> = {
  home: 'لوحة تحكم الورشة',
  calculator: 'حاسبة التكاليف',
  archive: 'أرشيف المنتجات',
  catalog: 'كتالوج الورشة',
  materials: 'خاماتي والمخزن',
  purchases: 'المشتريات والفواتير',
  suppliers: 'مورديني',
  suppliers_market: 'سوق الموردين',
  customers: 'عملائي',
  sales: 'المبيعات والطلبيات',
  invoices: 'الفواتير وعروض الأسعار',
  work_orders: 'أوامر الشغل',
  treasuries: 'الخزينة والعهد',
  accounts: 'دفتر الحسابات',
  fixed_assets: 'الأصول الثابتة',
  hr: 'شؤون العاملين',
  reports: 'التقارير المالية',
  ai_agent: 'صقر وشموسة AI',
  admin: 'لوحة الإدارة',
  appeals: 'الطعون والشكاوى',
  messaging: 'البوسطة والرسائل',
  marketplace: 'سوق الشمساوية',
  family: 'عيلة الشمساوية',
  supplier_catalog: 'كتالوج الخامات',
  supplier_orders: 'طلبات التوريد',
  supplier_customers: 'عملائي',
  supplier_finance: 'خزائن المورد',
  supplier_store: 'متجر المورد',
  supplier_erp_hub: 'الفروع والخزينة',
  supplier_pos: 'كاشير POS',
  supplier_warehouse_erp: 'المخازن والأصناف',
  supplier_hr_terminal: 'فريق العمل',
  personal_profile: 'صفحتي الشخصية',
  executive_brief: 'هلخصهالك',
  supplier_executive_brief: 'هلخصهالك للمورد',
  guide_start: 'نبدأ ورشتنا',
  guide_daily: 'يومك في الورشة',
  inventory_materials: 'جرد الخامات',
  inventory_audit: 'حركة المخزن',
  finished_products: 'المنتجات الجاهزة',
  my_store: 'استوديو المتجر',
  my_store_studio: 'متجري المباشر',
  my_orders: 'أوردراتي والطلبات',
  my_subscriptions: 'اشتراكاتي وباقاتي',
};

const DEFAULT_PROFILE: UserProfile = {
  id: '00000000-0000-0000-0000-000000000000',
  tenantId: '00000000-0000-0000-0000-000000000000',
  workshopId: '00000000-0000-0000-0000-000000000000',
  ownerUid: '00000000-0000-0000-0000-000000000000',
  email: 'artist@alshams.craft',
  artistName: 'فنان الشمساوية',
  brandName: 'الشمساوية هاند ميد',
  gender: 'male',
  phoneNumber: '01000000000',
  country: 'مصر',
  currency: 'EGP',
  currencySymbol: 'ج.م',
  selectedCrafts: ['macrame'],
  defaultVatPercent: 14,
  showTaxInfoOnInvoice: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  createdBy: 'system',
};

export const App: React.FC = () => {
  // Authentication & Profile state
  const [profile, setProfile] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('alshams_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          parsed &&
          parsed.id &&
          parsed.id !== 'workshop_demo' &&
          parsed.workshopId !== 'workshop_demo' &&
          parsed.id !== '00000000-0000-0000-0000-000000000000'
        ) {
          return parsed;
        } else {
          localStorage.removeItem('alshams_profile');
        }
      }
    } catch {
      // ignore
    }
    return null;
  });
  const profileRef = useRef<UserProfile | null>(profile);
  profileRef.current = profile;

  const featureFlags = useFeatureFlags();
  const [authChecking, setAuthChecking] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const search = window.location.search || '';
    const hash = window.location.hash || '';
    const hasUrlAuth =
      /[?&](code=|token_hash=|type=recovery|error=|error_code=)/i.test(search) ||
      /(type=recovery|access_token=|error=)/i.test(hash);
    return hasUrlAuth;
  });
  const [suspensionNotice, setSuspensionNotice] = useState<string | null>(null);
  const initialAuthRoute =
    typeof window !== 'undefined'
      ? resolveAuthRoute(
          window.location.pathname || '/',
          window.location.search || '',
          window.location.hash || ''
        )
      : null;
  const [showAuthGateway, setShowAuthGateway] = useState<boolean>(Boolean(initialAuthRoute));
  const [authGatewayMode, setAuthGatewayMode] = useState<'login' | 'signup'>(
    initialAuthRoute?.mode || 'login'
  );
  const [authRegisterRole, setAuthRegisterRole] = useState<'artisan' | 'supplier'>(
    initialAuthRoute?.role || 'artisan'
  );
  const [portalAuthSlug, setPortalAuthSlug] = useState<string | undefined>(
    initialAuthRoute?.accountSlug
  );
  const [oauthIntendedRole, setOauthIntendedRole] = useState<'artisan' | 'supplier'>('artisan');
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const pathname = window.location.pathname || '';
    const search = window.location.search || '';
    const hash = window.location.hash || '';
    return (
      /^\/(?:reset-password|recovery)(?:\/|$)/i.test(pathname) ||
      /[?&](recovery=1|type=recovery)/i.test(search) ||
      /type=recovery/i.test(hash)
    );
  });
  const [pendingGoogleSessionUser, setPendingGoogleSessionUser] = useState<{
    email: string;
    fullName?: string;
  } | null>(null);

  // Welcome message shown only once upon opening the app
  const [showWelcomeBanner, setShowWelcomeBanner] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return !sessionStorage.getItem('alshams_welcome_shown');
    }
    return true;
  });

  useEffect(() => {
    if (profile && showWelcomeBanner) {
      sessionStorage.setItem('alshams_welcome_shown', 'true');
      const timer = setTimeout(() => {
        setShowWelcomeBanner(false);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [profile, showWelcomeBanner]);

  const uiLayoutConfig = useUiLayoutConfig();
  const userSubscription = useUserSubscription(profile);

  // Global Unified 74-Theme Store Modal (triggered from "منصتي" card, Supplier Home, or own storefront)
  const [isGlobalThemeStoreOpen, setIsGlobalThemeStoreOpen] = useState<boolean>(false);
  const [globalThemeStoreToast, setGlobalThemeStoreToast] = useState<string | null>(null);
  const [dismissedPackageOnboarding, setDismissedPackageOnboarding] = useState(false);

  // التقاط كود الإحالة من الرابط تلقائياً عند زيارة أي رابط باقة أو حاسبة + تتبع دخول الأسواق العامة
  useEffect(() => {
    const refCode = captureReferralCodeFromCurrentUrl() || undefined;
    if (typeof window !== 'undefined') {
      const p = (window.location.pathname || '/').replace(/\/+$/, '').toLowerCase();
      if (p === '/market') {
        trackAnalyticsEvent({
          targetType: 'funnel',
          targetKey: 'standalone:market',
          targetLabel: 'سوق الشمساوية المركزي',
          eventType: 'funnel_view',
          refCode,
        });
      } else if (p === '/suppliers-market') {
        trackAnalyticsEvent({
          targetType: 'funnel',
          targetKey: 'standalone:suppliers_market',
          targetLabel: 'سوق الموردين B2B',
          eventType: 'funnel_view',
          refCode,
        });
      }
    }
  }, []);

  // التفعيل السلس التلقائي للباقة القادمة من أي رابط من الـ 20 رابط (مباشر أو إحالة — تسجيل جديد أو تسجيل دخول)
  useEffect(() => {
    if (!profile) return;
    const intent = consumePendingFunnelSignupIntent();
    if (!intent) return;
    const uid = profile.workshopId || profile.id || profile.email || '';
    if (!uid) return;
    if (intent.sourceFunnelKey) {
      trackAnalyticsEvent({
        targetType: 'funnel',
        targetKey: intent.sourceFunnelKey,
        eventType: 'funnel_signup',
        refCode: intent.refCode,
      });
    }
    const existingSub = getStoredUserSubscription(uid);
    const mergedPackageIds: SubscriptionPackageId[] = Array.from(
      new Set<SubscriptionPackageId>([
        ...(existingSub?.activePackageIds || []),
        'core_free',
        intent.packageId,
      ])
    );
    const mergedAiChoices = Array.from(
      new Set([
        ...(existingSub?.aiAssistantChoices || []),
        ...(intent.aiChoices || []),
        ...(intent.packageId === 'ai_assistants' && (!intent.aiChoices || intent.aiChoices.length === 0)
          ? (['shamousa', 'falcon'] as const)
          : []),
      ])
    );
    const saved = saveUserSubscription(uid, {
      activePackageIds: mergedPackageIds,
      aiAssistantChoices: mergedAiChoices.length > 0 ? mergedAiChoices : existingSub?.aiAssistantChoices,
      hasSelectedPackages: true,
      promoClaimed: true,
    });
    setDismissedPackageOnboarding(true);
    syncUserSubscriptionAndData(profile, saved, { forcePull: false }).catch(() => {});
    if (intent.savedCalcDraft) {
      try {
        localStorage.setItem(
          'alshams_pending_free_calc_draft',
          JSON.stringify(intent.savedCalcDraft)
        );
      } catch {}
    }
  }, [profile]);

  // Navigation & View state (clean URL per page: /treasuries, /materials, /purchases, /family, etc.)
  const [activeView, setActiveView] = useState<ActiveView>(() => {
    if (typeof window !== 'undefined') {
      const resolved = resolveViewFromPath(
        window.location.pathname || '/',
        window.location.search || '',
        window.location.hash || ''
      );
      if (resolved && VIEW_TITLES[resolved as ActiveView]) {
        return resolved as ActiveView;
      }
    }
    return 'home';
  });
  const [historyStack, setHistoryStack] = useState<ActiveView[]>([]);
  const [adminInitialTab, setAdminInitialTab] = useState<ExecutiveTab>('home');
  const [adminNavNonce, setAdminNavNonce] = useState<number>(0);
  const [openUnifiedPickerOnEnter, setOpenUnifiedPickerOnEnter] = useState<boolean>(false);
  const [catalogInitialTab, setCatalogInitialTab] = useState<'catalog' | 'store'>(() => {
    if (typeof window !== 'undefined' && /[?&]tab=store(?:&|$)/i.test(window.location.search || '')) {
      return 'store';
    }
    return 'catalog';
  });
  const [openDirectProductOnCatalogEnter, setOpenDirectProductOnCatalogEnter] = useState<boolean>(false);
  const [workOrdersInitialStage, setWorkOrdersInitialStage] = useState<'create' | 'issue' | 'receive' | undefined>(undefined);
  const [purchaseInitialMaterial, setPurchaseInitialMaterial] = useState<{
    materialId: string;
    materialName?: string;
    supplierId?: string;
    unitCost?: number;
    unitName?: string;
    quantity?: number;
  } | null>(null);

  const handleOpenPurchaseForMaterial = useCallback((mat: {
    materialId: string;
    materialName?: string;
    supplierId?: string;
    unitCost?: number;
    unitName?: string;
    quantity?: number;
  }) => {
    setPurchaseInitialMaterial(mat);
    setIsMaterialsModalOpen(false);
    setActiveView('purchases');
  }, []);

  useEffect(() => {
    purgeExpiredImageArchives();
    const timer = window.setInterval(() => {
      purgeExpiredImageArchives();
    }, 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Modals state
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState<boolean>(false);
  const [isProfileSettingsOpen, setIsProfileSettingsOpen] = useState<boolean>(false);
  const [isCraftsSelectorOpen, setIsCraftsSelectorOpen] = useState<boolean>(false);
  const [isUserGuideOpen, setIsUserGuideOpen] = useState<boolean>(false);
  const [userGuideSection, setUserGuideSection] = useState<string | undefined>(undefined);
  const [isCloudMigrationOpen, setIsCloudMigrationOpen] = useState<boolean>(false);
  const [isSyncCenterOpen, setIsSyncCenterOpen] = useState<boolean>(false);
  const [isSupportOpen, setIsSupportOpen] = useState<boolean>(false);
  const [isTourOpen, setIsTourOpen] = useState<boolean>(false);
  const [isExchangeRatesOpen, setIsExchangeRatesOpen] = useState<boolean>(false);
  const [isInventoryLedgerOpen, setIsInventoryLedgerOpen] = useState<boolean>(false);
  const [isMaterialsModalOpen, setIsMaterialsModalOpen] = useState<boolean>(false);
  const [isProductsModalOpen, setIsProductsModalOpen] = useState<boolean>(false);
  const [isAdminExpensesOpen, setIsAdminExpensesOpen] = useState<boolean>(false);

  // Quick creation modals
  const [isNewMaterialOpen, setIsNewMaterialOpen] = useState<boolean>(false);
  const [isNewClientOpen, setIsNewClientOpen] = useState<boolean>(false);
  const [isNewSupplierOpen, setIsNewSupplierOpen] = useState<boolean>(false);
  const [isNewEmployeeOpen, setIsNewEmployeeOpen] = useState<boolean>(false);

  // Dedicated Artisan & Supplier Storefront state
  const [isArtisanStoreModalOpen, setIsArtisanStoreModalOpen] = useState<boolean>(false);
  const [isSupplierStoreModalOpen, setIsSupplierStoreModalOpen] = useState<boolean>(false);
  const [selectedStoreOrderId, setSelectedStoreOrderId] = useState<string | undefined>(undefined);
  const [artisanStoreInitialTab, setArtisanStoreInitialTab] = useState<
    'studio' | 'products' | 'appearance' | 'promotions' | 'orders' | 'qr'
  >('studio');

  // Global Anti-Slip & Anti-Edge-Swipe-Back Lock across EVERY page & overlay
  useEffect(() => {
    return installGlobalAntiSwipeGuard();
  }, []);

  const handleOpenArtisanStore = (
    tab: 'studio' | 'products' | 'appearance' | 'promotions' | 'orders' | 'qr' = 'studio'
  ) => {
    if (profile?.accountRole === 'supplier') {
      setIsSupplierStoreModalOpen(true);
      return;
    }
    setSelectedStoreOrderId(undefined);
    if (tab === 'orders') {
      navigateTo('my_orders');
      return;
    }
    setArtisanStoreInitialTab(tab);
    navigateTo('my_store');
  };

  // Calculator interaction state
  const [calculatorInitialRecord, setCalculatorInitialRecord] = useState<SavedProductRecord | null>(null);
  const [calculatorExternalNotes, setCalculatorExternalNotes] = useState<string | null>(null);
  const [currentCategory, setCurrentCategory] = useState<CraftCategory>('جدارية');

  // WhatsApp Quote Sharing drawer state
  const [quoteRecord, setQuoteRecord] = useState<SavedProductRecord | null>(null);
  const [isQuoteDrawerOpen, setIsQuoteDrawerOpen] = useState<boolean>(false);

  // Notifications state
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [adminAlerts, setAdminAlerts] = useState<any[]>([]);
  const [notificationsInitialTab, setNotificationsInitialTab] = useState<'admin' | 'notifications' | 'messages'>('notifications');

  // Messaging Hub (بوسطة) & Announcements state
  const [isMessagesHubOpen, setIsMessagesHubOpen] = useState<boolean>(false);
  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !localStorage.getItem('alshams_permissions_prompted');
  });
  const [announcements, setAnnouncements] = useState<(AdminAnnouncement & { receipt?: WorkshopMessageReceipt })[]>([]);
  const [adminInboxUnreadCount, setAdminInboxUnreadCount] = useState<number>(0);
  const [unreadFamilyMessagesCount, setUnreadFamilyMessagesCount] = useState<number>(0);

  // Super Admin Multi-Tenant Workshop Switcher Context
  const [switchedWorkshopContext, setSwitchedWorkshopContext] = useState<any | null>(null);
  const [originalSuperAdminProfile, setOriginalSuperAdminProfile] = useState<UserProfile | null>(null);

  const isSuperAdminMode = Boolean(profile && isUserAdmin(profile) && !switchedWorkshopContext);

  const adminBellCounts = useMemo(() => {
    let workshopsCount = 0;
    let storeCount = 0;
    let systemCount = 0;
    adminAlerts.forEach((a) => {
      const cat = String(a?.category || a?.type || '').toLowerCase();
      if (cat.includes('product') || cat.includes('market') || cat.includes('order') || cat.includes('store')) {
        storeCount++;
      } else if (cat.includes('workshop') || cat.includes('app') || cat.includes('appeal')) {
        workshopsCount++;
      } else {
        systemCount++;
      }
    });
    return {
      messages: adminInboxUnreadCount,
      workshops: workshopsCount,
      store: storeCount,
      system: systemCount,
    };
  }, [adminAlerts, adminInboxUnreadCount]);

  // Search cache
  const [searchCache, setSearchCache] = useState<GlobalSearchDataCache>({
    customers: [],
    suppliers: [],
    products: [],
    materials: [],
    invoices: [],
    workOrders: [],
    employees: [],
  });

  // Theme Mode state: 'light' | 'dark' | 'night_focus'
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('theme') || localStorage.getItem('alshams_theme');
      if (saved === 'dark' || saved === 'night_focus') return 'dark';
      if (saved === 'light') return 'light';
      return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    }
    return 'light';
  });

  const isDarkMode = themeMode === 'dark' || themeMode === 'night_focus';

  // Root theme toggle handler: directly toggles document.documentElement.classList and saves in localStorage
  const handleToggleTheme = useCallback(() => {
    const root = document.documentElement;
    const isNowDark = !root.classList.contains('dark');
    if (isNowDark) {
      root.classList.add('dark');
      root.classList.remove('night-focus');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('alshams_theme', 'dark');
      setThemeMode('dark');
    } else {
      root.classList.remove('dark', 'night-focus');
      localStorage.setItem('theme', 'light');
      localStorage.setItem('alshams_theme', 'light');
      setThemeMode('light');
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'night_focus') {
      root.classList.add('dark', 'night-focus');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('alshams_theme', 'night_focus');
    } else if (themeMode === 'dark') {
      root.classList.add('dark');
      root.classList.remove('night-focus');
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('alshams_theme', 'dark');
    } else {
      root.classList.remove('dark', 'night-focus');
      localStorage.setItem('theme', 'light');
      localStorage.setItem('alshams_theme', 'light');
    }
    syncBrandFaviconFromCms(getStoredLandingCmsConfig());
  }, [themeMode]);

  // مزامنة إعدادات المنصة والأيقونات والهوية البصرية من السحابة بعد الرسم الأول لتجنب تزاحم البداية
  useEffect(() => {
    const applyBrandAssets = () => {
      syncBrandFaviconFromCms(getStoredLandingCmsConfig());
    };
    applyBrandAssets();
    const syncTimer = window.setTimeout(() => {
      syncPlatformSettingsFromCloud()
        .then(() => applyBrandAssets())
        .catch(() => {});
    }, 1400);
    window.addEventListener('alshams_landing_cms_updated', applyBrandAssets);
    return () => {
      window.clearTimeout(syncTimer);
      window.removeEventListener('alshams_landing_cms_updated', applyBrandAssets);
    };
  }, []);

  // Performance Mode / Reduced Motion state (سلاسة الأجهزة الضعيفة)
  const [isPerformanceMode, setIsPerformanceMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem('alshams_performance_mode') === 'true';
    } catch {
      return false;
    }
  });

  const handleTogglePerformanceMode = useCallback((enabled?: boolean) => {
    setIsPerformanceMode((prev) => {
      const next = enabled !== undefined ? enabled : !prev;
      try {
        localStorage.setItem('alshams_performance_mode', String(next));
      } catch {}
      if (next) {
        document.documentElement.classList.add('performance-mode');
      } else {
        document.documentElement.classList.remove('performance-mode');
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (isPerformanceMode) {
      document.documentElement.classList.add('performance-mode');
    } else {
      document.documentElement.classList.remove('performance-mode');
    }

    const handleEventToggle = (e: Event) => {
      const customEvent = e as CustomEvent<{ enabled?: boolean }>;
      handleTogglePerformanceMode(customEvent.detail?.enabled);
    };

    window.addEventListener('alshams_toggle_performance_mode', handleEventToggle);
    return () => window.removeEventListener('alshams_toggle_performance_mode', handleEventToggle);
  }, [isPerformanceMode, handleTogglePerformanceMode]);

  // Load search cache & notifications from local Dexie storage
  const loadSearchCacheAndNotifications = useCallback(async () => {
    if (!profile) return;
    const tid = await getCurrentWorkshopId(profile);
    try {
      const [custs, sups, prods, mats, emps, notifs] = await Promise.all([
        tenantStorage.getCustomers(tid),
        tenantStorage.getSuppliers(tid),
        tenantStorage.getProducts(tid),
        tenantStorage.getRawMaterials(tid),
        tenantStorage.getEmployees(tid),
        tenantStorage.getNotifications(tid),
      ]);
      setSearchCache({
        customers: custs as any[],
        suppliers: sups as any[],
        products: prods,
        materials: mats,
        invoices: [],
        workOrders: [],
        employees: emps,
      });
      setNotifications(notifs);
    } catch {
      // ignore
    }
  }, [profile]);

  useEffect(() => {
    loadSearchCacheAndNotifications();
  }, [loadSearchCacheAndNotifications]);

  // تشغيل الفحص الوقائي الدوري للتنبيهات الحقيقية (كل 60 ثانية + عند العودة للتطبيق وعودة الإنترنت)
  useEffect(() => {
    if (!profile) return;
    const tid = getCachedCurrentWorkshopId(profile);

    const runPeriodicRealNotificationCycle = () => {
      tenantStorage
        .generateProactiveNotifications(tid, profile)
        .then(() => loadSearchCacheAndNotifications())
        .catch(() => {});
      checkAndTriggerProactiveBrowserNotifications(tid, profile).catch(() => {});
      checkAndDispatchEquipmentMaintenanceAlerts(tid).catch(() => {});
    };

    runPeriodicRealNotificationCycle();

    const periodicTimer = window.setInterval(() => {
      runPeriodicRealNotificationCycle();
    }, 60 * 1000);

    const handleRefreshNotifications = () => {
      loadSearchCacheAndNotifications();
    };

    const handleNewOrder = () => {
      tenantStorage
        .generateProactiveNotifications(tid, profile)
        .then(() => loadSearchCacheAndNotifications())
        .catch(() => {});
    };

    const handleOnlineReconnect = () => {
      flushOfflineMutations().catch(() => {});
      runPeriodicRealNotificationCycle();
    };

    const handleVisibilityRefresh = () => {
      if (document.visibilityState === 'visible') {
        runPeriodicRealNotificationCycle();
      }
    };

    window.addEventListener('alshams_notifications_updated', handleRefreshNotifications);
    window.addEventListener('alshams_notifications_changed', handleRefreshNotifications);
    window.addEventListener('alshams_new_order_received', handleNewOrder);
    window.addEventListener('online', handleOnlineReconnect);
    document.addEventListener('visibilitychange', handleVisibilityRefresh);

    return () => {
      window.clearInterval(periodicTimer);
      window.removeEventListener('alshams_notifications_updated', handleRefreshNotifications);
      window.removeEventListener('alshams_notifications_changed', handleRefreshNotifications);
      window.removeEventListener('alshams_new_order_received', handleNewOrder);
      window.removeEventListener('online', handleOnlineReconnect);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
    };
  }, [
    profile?.tenantId,
    profile?.workshopId,
    profile?.id,
    userSubscription.activePackageIds.join(','),
    loadSearchCacheAndNotifications,
  ]);

  // توحيد معرّف الورشة الفعلي (workshops.id) مرة واحدة في الـprofile عند التحميل لتجنب استخدام profiles.id في أي شاشة
  useEffect(() => {
    if (!profile || profile.accountRole === 'supplier' || switchedWorkshopContext) return;
    let active = true;
    getCurrentWorkshopId(profile)
      .then((resolvedWid) => {
        if (!active || !resolvedWid) return;
        const curWid = profile.workshopId || profile.tenantId || profile.id;
        if (resolvedWid !== curWid || profile.tenantId !== resolvedWid || profile.workshopId !== resolvedWid) {
          setProfile((prev) => {
            if (!prev || prev.accountRole === 'supplier') return prev;
            const prevOwnerUid = (prev as any).ownerUid || (prev.id !== resolvedWid ? prev.id : undefined);
            const normalized: any = {
              ...prev,
              id: resolvedWid,
              workshopId: resolvedWid,
              tenantId: resolvedWid,
              ...(prevOwnerUid ? { ownerUid: prevOwnerUid } : {}),
            };
            try {
              localStorage.setItem('alshams_profile', JSON.stringify(normalized));
            } catch {}
            return normalized;
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile?.id, profile?.workshopId, profile?.tenantId, profile?.accountRole, switchedWorkshopContext]);

  // آلية المزامنة الدورية الهادئة في الخلفية ومزامنة الكتالوج والمتجر (مؤجلة لتجنب الضغط اللحظي عند الدخول)
  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    let hydrateTimer: ReturnType<typeof setTimeout> | null = null;
    let productSyncTimer: ReturnType<typeof setTimeout> | null = null;
    let cleanupProducts: () => void = () => {};

    let prefetchTimer: ReturnType<typeof setTimeout> | null = null;

    if (profile.accountRole !== 'supplier') {
      getCurrentWorkshopId(profile)
        .then((tid) => {
          if (
            cancelled ||
            !tid ||
            tid === 'workshop_demo' ||
            tid === '00000000-0000-0000-0000-000000000000'
          ) {
            return;
          }
          hydrateTimer = setTimeout(() => {
            if (cancelled) return;
            hydrateWorkshopIntoDexie(tid, {
              asSuperAdmin: isUserAdmin(profile) && !switchedWorkshopContext,
              userEmail: profile.email,
            }).catch(() => {});
          }, 9000);

          productSyncTimer = setTimeout(() => {
            if (cancelled) return;
            cleanupProducts = startProductSync(tid);
          }, 6000);
        })
        .catch(() => {});
    }

    // تسخين صامت لأكثر صفحتين استخداماً وقت خمول المتصفح لفتح فوري عند التنقل
    prefetchTimer = setTimeout(() => {
      const runPrefetch = () => {
        if (isUserAdmin(profile) && !switchedWorkshopContext) {
          import('./components/admin/AdminDashboard').catch(() => {});
        } else if (profile.accountRole === 'supplier') {
          import('./components/supplier/SupplierCatalogView').catch(() => {});
        } else {
          import('./components/catalog/WorkshopCatalog').catch(() => {});
          import('./components/store/LiveStorefrontStudioPage').catch(() => {});
        }
      };
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
      if (typeof ric === 'function') {
        ric(runPrefetch, { timeout: 2500 });
      } else {
        runPrefetch();
      }
    }, 3000);

    const cleanupQuiet = startQuietBackgroundSync(profile);
    return () => {
      cancelled = true;
      if (hydrateTimer) clearTimeout(hydrateTimer);
      if (productSyncTimer) clearTimeout(productSyncTimer);
      if (prefetchTimer) clearTimeout(prefetchTimer);
      cleanupQuiet();
      cleanupProducts();
    };
  }, [profile?.tenantId, profile?.workshopId, profile?.id, profile?.accountRole, switchedWorkshopContext]);

  // Check Supabase session on boot, handle password recovery & Google OAuth onboarding
  useEffect(() => {
    let mounted = true;
    let isChecking = false;
    let recoveryActive = false;

    const withAuthTimeout = <T,>(promise: PromiseLike<T>, ms: number, fallback: T): Promise<T> =>
      new Promise<T>((resolve) => {
        let settled = false;
        const t = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve(fallback);
          }
        }, ms);
        Promise.resolve(promise)
          .then((val) => {
            if (!settled) {
              settled = true;
              window.clearTimeout(t);
              resolve(val);
            }
          })
          .catch(() => {
            if (!settled) {
              settled = true;
              window.clearTimeout(t);
              resolve(fallback);
            }
          });
      });

    const applyProfileIfChanged = (next: UserProfile) => {
      setProfile((prev) => {
        if (
          prev &&
          prev.id === next.id &&
          prev.updatedAt === next.updatedAt &&
          prev.status === next.status &&
          prev.brandName === next.brandName &&
          prev.artistName === next.artistName &&
          prev.logoUrl === next.logoUrl &&
          prev.role === next.role &&
          prev.accountRole === next.accountRole
        ) {
          return prev;
        }
        return next;
      });
    };

    // Hard failsafe: never allow the initial auth check to stall on slow mobile connections
    const authBootFailsafeTimer = window.setTimeout(() => {
      if (mounted) {
        setAuthChecking(false);
      }
    }, 900);

    if (typeof window !== 'undefined') {
      const searchStr = window.location.search || '';
      const hashStr = window.location.hash || '';
      if (/[?&](recovery=1|type=recovery)/i.test(searchStr) || /type=recovery/i.test(hashStr)) {
        recoveryActive = true;
      }
    }

    async function handleInitialUrlAuthParams() {
      if (typeof window === 'undefined') return;
      try {
        const searchParams = new URLSearchParams(window.location.search || '');
        const hashRaw = (window.location.hash || '').replace(/^#/, '');
        const hashParams = new URLSearchParams(hashRaw.startsWith('/') ? '' : hashRaw);

        const urlError =
          searchParams.get('error') ||
          hashParams.get('error') ||
          searchParams.get('error_code') ||
          hashParams.get('error_code');
        const urlErrorDesc =
          searchParams.get('error_description') || hashParams.get('error_description');

        if (urlError || urlErrorDesc) {
          const combined = `${urlError || ''} ${urlErrorDesc || ''}`.toLowerCase();
          if (mounted) {
            if (combined.includes('expired') || combined.includes('otp_expired')) {
              setSuspensionNotice(
                'انتهت صلاحية رابط استعادة كلمة المرور أو تم استخدامه مسبقاً، يرجى طلب رابط جديد.'
              );
            } else if (combined.includes('access_denied') || combined.includes('cancel')) {
              setSuspensionNotice('تم إلغاء تسجيل الدخول، يمكنك المحاولة مرة أخرى.');
            } else if (
              combined.includes('provider is not enabled') ||
              combined.includes('unsupported provider')
            ) {
              setSuspensionNotice(
                'تسجيل الدخول عبر Google غير مفعّل حالياً في إعدادات Supabase (Authentication → Providers → Google).'
              );
            } else {
              const translated = getArabicSupabaseError({
                message: urlErrorDesc || urlError || '',
                code: urlError || undefined,
              });
              setSuspensionNotice(
                translated.arabicMessage || 'حدث خطأ في رابط التحقق، يرجى المحاولة مرة أخرى.'
              );
            }
            recoveryActive = false;
            setIsPasswordRecovery(false);
            setShowAuthGateway(true);
            setAuthGatewayMode('login');
          }
          try {
            localStorage.removeItem('alshams_pending_recovery_ts');
          } catch {}
          window.history.replaceState({}, '', '/');
          return;
        }

        const tokenHash = searchParams.get('token_hash');
        const typeParam = searchParams.get('type');
        if (tokenHash && typeParam === 'recovery') {
          recoveryActive = true;
          if (mounted) setIsPasswordRecovery(true);

          if (!processedRecoveryTokens.has(tokenHash)) {
            processedRecoveryTokens.add(tokenHash);
            const { error: otpErr } = await supabase.auth.verifyOtp({
              token_hash: tokenHash,
              type: 'recovery',
            });
            if (otpErr && mounted) {
              recoveryActive = false;
              setIsPasswordRecovery(false);
              setSuspensionNotice(
                'رابط استعادة كلمة المرور غير صالح أو منتهي الصلاحية، يرجى طلب رابط جديد.'
              );
              setShowAuthGateway(true);
              setAuthGatewayMode('login');
              window.history.replaceState({}, '', '/');
              return;
            }
          }
          try {
            localStorage.removeItem('alshams_pending_recovery_ts');
          } catch {}
          window.history.replaceState({}, '', '/?recovery=1');
        }
      } catch {}
    }

    async function checkSession() {
      if (isChecking) return;
      isChecking = true;
      try {
        const hadCodeInUrl =
          typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search || '').has('code');

        await handleInitialUrlAuthParams();

        let hasStoredSbSession = false;
        try {
          if (typeof window !== 'undefined') {
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i) || '';
              if (k.startsWith('sb-') && k.endsWith('-auth-token') && localStorage.getItem(k)) {
                hasStoredSbSession = true;
                break;
              }
            }
          }
        } catch {}

        const sessRes = await withAuthTimeout(
          supabase.auth.getSession(),
          4000,
          { data: { session: null }, error: null } as any
        );
        let session = sessRes?.data?.session ?? null;

        if (!session && (hadCodeInUrl || hasStoredSbSession) && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
          const refRes = await withAuthTimeout(
            supabase.auth.refreshSession(),
            4500,
            { data: { session: null }, error: null } as any
          );
          if (refRes?.data?.session) {
            session = refRes.data.session;
          }
        }

        if (session && isJwtRecoverySession(session)) {
          recoveryActive = true;
        }

        if (!session && hadCodeInUrl) {
          let pendingRecoveryRecent = false;
          try {
            const ts = Number(localStorage.getItem('alshams_pending_recovery_ts') || '0');
            pendingRecoveryRecent = ts > 0 && Date.now() - ts < 30 * 60 * 1000;
            localStorage.removeItem('alshams_pending_recovery_ts');
          } catch {}

          if (mounted) {
            const wasRecovery = pendingRecoveryRecent || recoveryActive;
            recoveryActive = false;
            setIsPasswordRecovery(false);
            setSuspensionNotice(
              wasRecovery
                ? 'تعذر التحقق من رابط استعادة كلمة المرور (قد يكون الرابط منتهياً أو فُتح من متصفح/رابط مختلف). يرجى طلب رابط جديد من "نسيت كلمة المرور؟".'
                : 'تعذر إكمال التحقق من الرابط، يرجى المحاولة مرة أخرى من شاشة الدخول.'
            );
            setShowAuthGateway(true);
            setAuthGatewayMode('login');
            setAuthChecking(false);
          }
          window.history.replaceState({}, '', '/');
          return;
        }

        if (recoveryActive) {
          try {
            localStorage.removeItem('alshams_pending_recovery_ts');
          } catch {}
          if (mounted) {
            setIsPasswordRecovery(true);
            setShowAuthGateway(false);
            setAuthChecking(false);
          }
          return;
        }

        if (session?.user && mounted) {
          // Run status check, live server admin role sync, supplier lookup, and workshop lookup in ONE parallel batch
          const [pCheck, liveAdminRole, supplierProfile, wsRes] = await Promise.all([
            withAuthTimeout(
              supabase
                .from('profiles')
                .select('status, workshop_id')
                .eq('id', session.user.id)
                .maybeSingle(),
              4000,
              { data: null, error: null } as any
            ),
            withAuthTimeout(syncMyAdminRoleFromServer(), 4000, null),
            withAuthTimeout(getCurrentSupplierFromSupabase(session.user), 4500, null),
            withAuthTimeout(getCurrentWorkshopFromSupabase(session.user), 5500, { workshop: null } as any),
          ]);

          if (!mounted) return;

          const profStatus = pCheck?.data?.status;
          const workshop = wsRes?.workshop || null;
          const sessionEmail = String(session.user.email || '').trim();
          const isActiveSessionAdmin = Boolean(liveAdminRole?.isAdmin) || isEmailActiveAdmin(sessionEmail);

          if (
            !isActiveSessionAdmin &&
            (profStatus === 'suspended' ||
              workshop?.status === 'suspended' ||
              (workshop as any)?.isFrozen)
          ) {
            await supabase.auth.signOut().catch(() => {});
            localStorage.removeItem('alshams_profile');
            if (mounted) {
              setProfile(null);
              setPendingGoogleSessionUser(null);
              setSuspensionNotice('تم تعليق حساب الورشة مؤقتاً، يرجى مراجعة إدارة عيلة الشمساوية');
              setAuthChecking(false);
            }
            return;
          }

          if (supplierProfile && !isActiveSessionAdmin) {
            if (
              supplierProfile.status === 'suspended' ||
              supplierProfile.status === 'banned' ||
              supplierProfile.isFrozen
            ) {
              await supabase.auth.signOut().catch(() => {});
              localStorage.removeItem('alshams_profile');
              localStorage.removeItem('alshams_supplier_profile');
              setProfile(null);
              setPendingGoogleSessionUser(null);
              setSuspensionNotice('تم تعليق حساب المورد مؤقتاً، يرجى مراجعة إدارة عيلة الشمساوية');
              setAuthChecking(false);
              return;
            }
            setPendingGoogleSessionUser(null);
            setShowAuthGateway(false);
            applyProfileIfChanged(supplierProfile);
            localStorage.setItem('alshams_profile', JSON.stringify(supplierProfile));
          } else if (workshop) {
            const hydratedWorkshop: UserProfile = isActiveSessionAdmin
              ? { ...workshop, role: 'superadmin' }
              : {
                  ...workshop,
                  role:
                    workshop.role === 'admin' || workshop.role === 'superadmin'
                      ? 'artisan'
                      : workshop.role,
                };
            setPendingGoogleSessionUser(null);
            setShowAuthGateway(false);
            applyProfileIfChanged(hydratedWorkshop);
            localStorage.setItem('alshams_profile', JSON.stringify(hydratedWorkshop));
            window.setTimeout(() => {
              flushProductSync(hydratedWorkshop.workshopId || hydratedWorkshop.id).catch(() => {});
            }, 3000);
          } else if (isActiveSessionAdmin) {
            // Active Super Admin / Delegated Admin without a workshop row -> build instant Super Admin profile
            const meta = (session.user.user_metadata || {}) as any;
            const nowTs = Date.now();
            const fallbackAdminWid =
              pCheck?.data?.workshop_id || meta.workshop_id || meta.workshopId || session.user.id;
            const adminProfile: UserProfile = {
              id: fallbackAdminWid,
              workshopId: fallbackAdminWid,
              tenantId: fallbackAdminWid,
              ownerUid: session.user.id,
              email: sessionEmail,
              brandName: 'إدارة منظومة الشمساوية',
              artistName: meta.full_name || meta.name || liveAdminRole?.title || 'سوبر أدمن',
              gender: 'male',
              phoneNumber: '',
              country: 'مصر',
              currency: 'EGP',
              currencySymbol: 'ج.م',
              selectedCrafts: [],
              defaultVatPercent: 14,
              showTaxInfoOnInvoice: false,
              role: 'superadmin',
              status: 'active',
              createdAt: nowTs,
              updatedAt: nowTs,
              createdBy: sessionEmail,
            };
            setPendingGoogleSessionUser(null);
            setShowAuthGateway(false);
            applyProfileIfChanged(adminProfile);
            localStorage.setItem('alshams_profile', JSON.stringify(adminProfile));
          } else {
            // New OAuth/Google user with a valid Supabase session but no workshop/supplier yet
            const userEmail = sessionEmail;
            const savedRaw = localStorage.getItem('alshams_profile');
            let hasMatchingLocal = false;
            if (savedRaw) {
              try {
                const p = JSON.parse(savedRaw);
                if (p?.email?.toLowerCase() === userEmail.toLowerCase() && p?.id && p.id !== 'workshop_demo') {
                  hasMatchingLocal = true;
                }
              } catch {}
            }
            if (!hasMatchingLocal) {
              const meta = (session.user.user_metadata || {}) as any;
              try {
                const intended = localStorage.getItem('alshams_oauth_intended_role');
                if (intended === 'supplier') setOauthIntendedRole('supplier');
                else setOauthIntendedRole('artisan');
                localStorage.removeItem('alshams_oauth_intended_role');
              } catch {}
              setPendingGoogleSessionUser({
                email: userEmail,
                fullName: meta.full_name || meta.name || meta.artist_name,
              });
            }
          }
        } else if (!session && mounted) {
          setPendingGoogleSessionUser(null);
          const saved = localStorage.getItem('alshams_profile');
          if (!saved) {
            setProfile(null);
          }
        }
      } catch (err) {
        console.warn('[App Auth] Session check notice:', err);
      } finally {
        isChecking = false;
        window.clearTimeout(authBootFailsafeTimer);
        if (mounted) setAuthChecking(false);
      }
    }

    checkSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (session && isJwtRecoverySession(session))) {
        recoveryActive = true;
        try {
          localStorage.removeItem('alshams_pending_recovery_ts');
        } catch {}
        if (mounted) {
          setIsPasswordRecovery(true);
          setShowAuthGateway(false);
          setAuthChecking(false);
        }
        return;
      }
      if (event === 'SIGNED_OUT') {
        recoveryActive = false;
        if (mounted) {
          setIsPasswordRecovery(false);
          setPendingGoogleSessionUser(null);
          setProfile(null);
          localStorage.removeItem('alshams_profile');
          localStorage.removeItem('alshams_supplier_profile');
        }
        return;
      }

      // Skip silent token renewals & initial session replay (checkSession already ran on mount)
      if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
        return;
      }

      if (event === 'SIGNED_IN' && session?.user && mounted && !recoveryActive) {
        const w = window as any;
        const loginInProgressTs = Number(w.__alshamsLoginInProgressTs || 0);
        const justSignedIn = w.__alshamsJustSignedIn as { uid?: string; ts?: number } | undefined;
        const now = Date.now();

        // AuthGateway handles direct email/password login cleanly — never run a duplicate parallel waterfall
        if (loginInProgressTs > 0 && now - loginInProgressTs < 15000) {
          return;
        }
        if (justSignedIn?.uid === session.user.id && now - Number(justSignedIn.ts || 0) < 15000) {
          return;
        }
        if (profileRef.current?.ownerUid === session.user.id) {
          return;
        }

        // Always defer out of Supabase's internal auth lock callback to prevent Web Lock deadlocks
        window.setTimeout(() => {
          if (mounted && !recoveryActive) {
            checkSession();
          }
        }, 0);
      }
    });

    return () => {
      mounted = false;
      window.clearTimeout(authBootFailsafeTimer);
      subscription.unsubscribe();
    };
  }, []);

  const fetchWithTimeout = useCallback(async (url: string, init: RequestInit = {}, timeoutMs = 7000): Promise<Response> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      window.clearTimeout(timer);
    }
  }, []);

  // Check workshop suspension/ban status and auto-unfreeze if time expired
  const checkWorkshopStatus = useCallback(async () => {
    if (!profile) return;
    const wid = profile.workshopId || profile.id;
    if (!wid || wid === 'workshop_demo' || wid === '00000000-0000-0000-0000-000000000000') return;

    try {
      const res = await fetchWithTimeout(
        '/api/workshop/my-status',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workshopId: wid }),
        },
        7000
      );
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data?.success && data.workshop) {
        const sw = data.workshop;
        setProfile((prev) => {
          if (!prev) return null;
          const nextStatus = sw.status || 'active';
          const nextAppealStatus = sw.appeal_status || 'none';
          const nextFrozen = nextStatus === 'suspended' || nextStatus === 'banned';
          if (
            prev.status === nextStatus &&
            prev.isFrozen === nextFrozen &&
            (prev.appeal_status || 'none') === nextAppealStatus &&
            (prev.suspension_reason || null) === (sw.suspension_reason || null)
          ) {
            return prev;
          }
          const merged: UserProfile = {
            ...prev,
            status: nextStatus,
            suspension_reason: sw.suspension_reason,
            suspensionReason: sw.suspension_reason,
            suspension_duration: sw.suspension_duration,
            suspensionDuration: sw.suspension_duration,
            suspended_until: sw.suspended_until,
            suspendedUntil: sw.suspended_until,
            appeal_status: nextAppealStatus,
            appealStatus: nextAppealStatus,
            appeal_message: sw.appeal_message,
            appealMessage: sw.appeal_message,
            rejection_reason: sw.rejection_reason,
            rejectionReason: sw.rejection_reason,
            appeal_submitted_at: sw.appeal_submitted_at,
            appealSubmittedAt: sw.appeal_submitted_at,
            isFrozen: nextFrozen,
          };
          localStorage.setItem('alshams_profile', JSON.stringify(merged));
          return merged;
        });
      }
    } catch {
      // ignore timeout/network noise
    }
  }, [profile?.workshopId, profile?.id, fetchWithTimeout]);

  // Load Admin Announcements & Messages
  const loadAnnouncements = useCallback(async () => {
    if (!profile) return;
    const wid = profile.workshopId || profile.id;
    if (!wid || wid === 'workshop_demo' || wid === '00000000-0000-0000-0000-000000000000') return;

    try {
      const res = await fetchWithTimeout(
        `/api/announcements?workshopId=${encodeURIComponent(wid)}`,
        {
          headers: {
            'x-workshop-id': wid,
            ...(profile.email ? { 'x-user-email': profile.email } : {}),
          },
        },
        7000
      );
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (Array.isArray(data?.announcements)) {
        setAnnouncements(data.announcements);
      }
    } catch {
      // ignore timeout/network noise
    }
  }, [profile?.workshopId, profile?.id, profile?.email, fetchWithTimeout]);

  // Load Super Admin notifications (product approvals, workshop applications, appeals)
  const loadAdminAlerts = useCallback(async () => {
    if (!profile || !isUserAdmin(profile)) {
      setAdminAlerts([]);
      return;
    }
    try {
      const headers: Record<string, string> = {
        'x-user-email': profile.email || 'hmb.top.tube@gmail.com',
      };
      try {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.access_token) {
          headers['Authorization'] = `Bearer ${data.session.access_token}`;
        }
      } catch {}
      const res = await fetchWithTimeout('/api/admin/notifications', { headers }, 7000);
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (Array.isArray(data?.notifications)) {
          setAdminAlerts(data.notifications);
        }
      }
    } catch {}
  }, [profile?.email, profile?.role, fetchWithTimeout]);

  const handleDismissAdminAlert = useCallback(async (alertId: string) => {
    setAdminAlerts((prev) => prev.filter((a) => a.id !== alertId));
    try {
      const headers: Record<string, string> = {
        'x-user-email': profile?.email || 'hmb.top.tube@gmail.com',
      };
      try {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.access_token) {
          headers['Authorization'] = `Bearer ${data.session.access_token}`;
        }
      } catch {}
      await fetchWithTimeout(
        `/api/admin/notifications/${encodeURIComponent(alertId)}`,
        {
          method: 'DELETE',
          headers,
        },
        7000
      );
      window.dispatchEvent(new CustomEvent('alshams_admin_alerts_changed'));
    } catch {}
  }, [profile?.email, fetchWithTimeout]);

  const loadAdminInboxUnreadCount = useCallback(async () => {
    if (!profile || !isUserAdmin(profile) || switchedWorkshopContext) {
      setAdminInboxUnreadCount(0);
      return;
    }
    try {
      const headers: Record<string, string> = {
        'x-user-email': profile.email || 'hmb.top.tube@gmail.com',
      };
      try {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.access_token) {
          headers['Authorization'] = `Bearer ${data.session.access_token}`;
        }
      } catch {}
      const res = await fetchWithTimeout('/api/admin/inbox', { headers }, 7000);
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (typeof data?.unreadCount === 'number') {
          setAdminInboxUnreadCount(data.unreadCount);
        } else if (Array.isArray(data?.inbox)) {
          setAdminInboxUnreadCount(data.inbox.filter((m: any) => !m.admin_read_at).length);
        }
      }
    } catch {}
  }, [profile?.email, profile?.role, switchedWorkshopContext, fetchWithTimeout]);

  // Deferred & periodic cloud check for real announcements, admin alerts, and inbox messages (every 60s)
  useEffect(() => {
    let initTimer: ReturnType<typeof setTimeout> | null = null;
    let pollTimer: number | null = null;
    const runCloudChecks = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      loadAnnouncements();
      loadAdminAlerts();
      loadAdminInboxUnreadCount();
    };
    if (profile?.id) {
      initTimer = setTimeout(() => {
        checkWorkshopStatus();
        runCloudChecks();
      }, 600);
      pollTimer = window.setInterval(runCloudChecks, 60 * 1000);
    }
    const handleAdminAlertsChanged = () => {
      loadAdminAlerts();
    };
    const handleAdminInboxChanged = () => {
      loadAdminInboxUnreadCount();
    };
    const handleVisibilityPoll = () => {
      if (document.visibilityState === 'visible' && profile?.id) {
        runCloudChecks();
      }
    };
    window.addEventListener('alshams_admin_alerts_changed', handleAdminAlertsChanged);
    window.addEventListener('alshams_admin_inbox_changed', handleAdminInboxChanged);
    document.addEventListener('visibilitychange', handleVisibilityPoll);
    return () => {
      if (initTimer) clearTimeout(initTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
      window.removeEventListener('alshams_admin_alerts_changed', handleAdminAlertsChanged);
      window.removeEventListener('alshams_admin_inbox_changed', handleAdminInboxChanged);
      document.removeEventListener('visibilitychange', handleVisibilityPoll);
    };
  }, [profile?.id, profile?.workshopId, checkWorkshopStatus, loadAnnouncements, loadAdminAlerts, loadAdminInboxUnreadCount]);

  // Audible + top-bar real-notification dispatcher whenever a brand-new real alert/notification arrives
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const seenAdminAlertIdsRef = useRef<Set<string>>(new Set());
  const prevUnreadMessagesCountRef = useRef<number>(0);
  const notifDispatcherArmedAtRef = useRef<number>(0);

  useEffect(() => {
    seenNotifIdsRef.current = new Set();
    seenAdminAlertIdsRef.current = new Set();
    prevUnreadMessagesCountRef.current = 0;
    // Allow initial Dexie & cloud hydration to settle silently before ringing for genuinely new arrivals
    notifDispatcherArmedAtRef.current = profile?.id ? Date.now() + 4000 : Number.MAX_SAFE_INTEGER;
  }, [profile?.id]);

  useEffect(() => {
    if (!profile?.id) return;
    const unread = notifications.filter((n) => !n.isRead);
    const isArmed = Date.now() >= notifDispatcherArmedAtRef.current;
    const fresh = isArmed ? unread.filter((n) => !seenNotifIdsRef.current.has(n.id)) : [];
    unread.forEach((n) => seenNotifIdsRef.current.add(n.id));
    if (fresh.length > 0) {
      const top = fresh[0];
      const isOrder =
        top.type === 'order_due' ||
        top.type === 'delivery' ||
        /طلبية|أوردر/i.test(`${top.title} ${top.message}`);
      dispatchArtisanNotification(top.title || 'إشعار جديد — الشمساوية', {
        body: top.message || 'لديك تنبيه جديد في منظومة الشمساوية.',
        tag: `notif-${top.id}`,
        url: isOrder ? '/#orders' : '/',
        kind: isOrder ? 'order' : 'urgent',
      }).catch(() => {});
    }
  }, [notifications, profile?.id]);

  useEffect(() => {
    if (!profile?.id || !isUserAdmin(profile)) return;
    const isArmed = Date.now() >= notifDispatcherArmedAtRef.current;
    const fresh = isArmed ? adminAlerts.filter((a) => !seenAdminAlertIdsRef.current.has(a.id)) : [];
    adminAlerts.forEach((a) => seenAdminAlertIdsRef.current.add(a.id));
    if (fresh.length > 0) {
      const top = fresh[0];
      dispatchArtisanNotification(top.title || 'تنبيه إداري جديد — الشمساوية', {
        body: top.message || 'يوجد طلب أو إشعار إداري جديد بانتظار المراجعة.',
        tag: `admin-alert-${top.id}`,
        url: '/',
        kind: 'urgent',
      }).catch(() => {});
    }
  }, [adminAlerts, profile]);

  // Realtime subscription for incoming announcements, artist replies, and status changes (deferred 1.5s)
  useEffect(() => {
    if (!profile) return;
    const wid = profile.workshopId || profile.id;
    if (!wid || wid === 'workshop_demo' || wid === '00000000-0000-0000-0000-000000000000') return;

    let announcementsChannel: any = null;
    let workshopChannel: any = null;
    let adminInboxChannel: any = null;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      announcementsChannel = supabase
        .channel(`public_admin_announcements_live_${wid}_${uniqueSuffix}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'admin_announcements' },
          (payload) => {
            const newAnn = payload.new as any;
            if (newAnn?.recipient_type !== 'super_admin_alert' && (newAnn.recipient_type === 'all' || newAnn.recipient_workshop_id === wid)) {
              if (!isUserAdmin(profile) || switchedWorkshopContext) {
                playPostaNotificationSound();
                const sender = String(newAnn.sender_name || 'إدارة الشمساوية');
                const preview = String(newAnn.title || newAnn.body || 'رسالة جديدة في البوسطة');
                notifyNewMessage(sender, preview).catch(() => {});
              }
              loadAnnouncements();
            }
          }
        )
        .subscribe();

      workshopChannel = supabase
        .channel(`public_workshops_live_${wid}_${uniqueSuffix}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'workshops', filter: `id=eq.${wid}` },
          () => {
            checkWorkshopStatus();
          }
        )
        .subscribe();

      adminInboxChannel =
        isUserAdmin(profile) && !switchedWorkshopContext
          ? supabase
              .channel(`admin_inbox_live_${wid}_${uniqueSuffix}`)
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'workshop_messages_receipts' },
                (payload) => {
                  const row = (payload.new as any) || {};
                  if (row.reply_text) {
                    playPostaNotificationSound();
                    notifyNewMessage('رد جديد من ورشة', String(row.reply_text).slice(0, 90)).catch(() => {});
                    loadAdminInboxUnreadCount();
                    window.dispatchEvent(new CustomEvent('alshams_admin_inbox_changed'));
                  }
                }
              )
              .subscribe()
          : null;
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (announcementsChannel) supabase.removeChannel(announcementsChannel).catch(() => {});
      if (workshopChannel) supabase.removeChannel(workshopChannel).catch(() => {});
      if (adminInboxChannel) supabase.removeChannel(adminInboxChannel).catch(() => {});
    };
  }, [profile?.workshopId, profile?.id, profile?.role, switchedWorkshopContext, loadAnnouncements, checkWorkshopStatus, loadAdminInboxUnreadCount]);

  // Calculate unread Mail messages count cleanly (Super Admin -> incoming inbox; Artist -> incoming announcements)
  const unreadMessagesCount =
    isUserAdmin(profile) && !switchedWorkshopContext
      ? adminInboxUnreadCount
      : announcements.filter((a) => !a.receipt || !a.receipt.read_at).length;

  const jewelNotificationSummary = useMemo<JewelNotificationSummary>(() => {
    const unreadNotifs = notifications.filter((n) => !n.isRead);
    let privateStore = 0;
    let publicMarket = 0;
    let general = 0;
    let latestTitle = '';
    let latestBody = '';
    let latestCategory: JewelNotificationCategory = 'general';

    const classifyNotification = (n: NotificationItem): JewelNotificationCategory => {
      const text = `${n.type || ''} ${n.title || ''} ${n.message || ''}`.toLowerCase();
      if (
        text.includes('supplier_order') ||
        text.includes('store_order') ||
        text.includes('b2b') ||
        text.includes('طلب متجر') ||
        text.includes('طلب توريد') ||
        text.includes('أوردر') ||
        text.includes('متجرك') ||
        text.includes('طلب جديد')
      ) {
        return 'private_store';
      }
      if (
        text.includes('market') ||
        text.includes('سوق') ||
        text.includes('المتجر العام') ||
        text.includes('منتج معلق')
      ) {
        return 'public_market';
      }
      return 'general';
    };

    const sortedUnread = [...unreadNotifs].sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
    );

    sortedUnread.forEach((n, idx) => {
      const cat = classifyNotification(n);
      if (cat === 'private_store') privateStore++;
      else if (cat === 'public_market') publicMarket++;
      else general++;
      if (idx === 0) {
        latestTitle = n.title || '';
        latestBody = n.message || '';
        latestCategory = cat;
      }
    });

    if (profile && isUserAdmin(profile)) {
      adminAlerts.forEach((a) => {
        const cat = String(a?.category || a?.type || '').toLowerCase();
        if (cat.includes('market') || cat.includes('product')) {
          publicMarket++;
        } else if (cat.includes('order') || cat.includes('store')) {
          privateStore++;
        } else {
          general++;
        }
      });
      if (!latestTitle && adminAlerts.length > 0) {
        const firstAlert: any = adminAlerts[0];
        latestTitle = String(firstAlert?.title || 'تنبيه إداري جديد');
        latestBody = String(firstAlert?.message || firstAlert?.description || '');
        latestCategory = 'general';
      }
    }

    if (!latestTitle && unreadMessagesCount > 0) {
      latestTitle = 'رسائل جديدة من الإدارة';
      latestBody = `لديك ${unreadMessagesCount} رسالة غير مقروءة.`;
      latestCategory = 'admin_messages';
    } else if (!latestTitle && unreadFamilyMessagesCount > 0) {
      latestTitle = 'رسائل جديدة في عيلة الشمساوية';
      latestBody = `لديك ${unreadFamilyMessagesCount} رسالة جديدة في شات العيلة.`;
      latestCategory = 'family_messages';
    }

    const total =
      privateStore + publicMarket + unreadMessagesCount + unreadFamilyMessagesCount + general;

    return {
      total,
      privateStore,
      publicMarket,
      adminMessages: unreadMessagesCount,
      familyMessages: unreadFamilyMessagesCount,
      general,
      latestTitle,
      latestBody,
      latestCategory,
    };
  }, [notifications, adminAlerts, unreadMessagesCount, unreadFamilyMessagesCount, profile]);

  useEffect(() => {
    if (!profile?.id) return;
    const isArmed = Date.now() >= notifDispatcherArmedAtRef.current;
    if (isArmed && unreadMessagesCount > prevUnreadMessagesCountRef.current) {
      dispatchArtisanNotification('✉️ رسالة إدارية جديدة — الشمساوية', {
        body: `لديك ${unreadMessagesCount} رسالة غير مقروءة في صندوق الرسائل.`,
        tag: `inbox-${unreadMessagesCount}`,
        url: '/#messages',
        kind: 'message',
      }).catch(() => {});
    }
    prevUnreadMessagesCountRef.current = unreadMessagesCount;
  }, [unreadMessagesCount, profile?.id]);

  // Register Web Push Service Worker for real-time background workshop alerts & offline sync
  useEffect(() => {
    registerServiceWorker().catch(() => {});
    const cleanupSync = initOfflineSyncListeners();
    const tenant = profile?.tenantId || profile?.workshopId || profile?.id;
    if (tenant) {
      checkAndDispatchEquipmentMaintenanceAlerts(tenant).catch(() => {});
    }

    if (
      profile &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      subscribeToWebPush({
        workshopId: profile.workshopId || profile.id,
        email: profile.email,
        isSuperAdmin: isUserAdmin(profile) && !switchedWorkshopContext,
      }).catch(() => {});
    }

    const handleSwMessage = (event: MessageEvent) => {
      const data = event?.data;
      if (!data) return;
      if (data.type === 'PUSH_RECEIVED') {
        const kind = data?.payload?.kind;
        if (kind === 'order') {
          playNewOrderAlarmSound();
        } else if (kind === 'urgent') {
          playUrgentNotificationSound();
        } else {
          playPostaNotificationSound();
        }
        loadAnnouncements();
        loadSearchCacheAndNotifications();
        if (profile && isUserAdmin(profile)) {
          loadAdminAlerts();
          loadAdminInboxUnreadCount();
        }
      } else if (data.type === 'TRIGGER_OFFLINE_SYNC') {
        flushOfflineMutations().catch(() => {});
      }
    };

    const clearAppBadgeSafe = () => {
      try {
        const navAny = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
        if (typeof navAny.clearAppBadge === 'function') {
          navAny.clearAppBadge().catch(() => {});
        }
      } catch {}
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        clearAppBadgeSafe();
      }
    };

    const handleFirstGestureUnlock = () => {
      unlockAudioEngine();
    };

    clearAppBadgeSafe();
    window.addEventListener('focus', clearAppBadgeSafe);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('pointerdown', handleFirstGestureUnlock, { once: true, passive: true });
    window.addEventListener('touchstart', handleFirstGestureUnlock, { once: true, passive: true });

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      cleanupSync();
      window.removeEventListener('focus', clearAppBadgeSafe);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('pointerdown', handleFirstGestureUnlock);
      window.removeEventListener('touchstart', handleFirstGestureUnlock);
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, [
    profile?.tenantId,
    profile?.workshopId,
    profile?.id,
    profile?.email,
    switchedWorkshopContext,
    loadAnnouncements,
    loadSearchCacheAndNotifications,
    loadAdminAlerts,
    loadAdminInboxUnreadCount,
  ]);

  // Isolated & deferred Supabase Realtime + Reliable 15s Active-Tab Cloud Poll for incoming store orders
  useEffect(() => {
    const activeWorkshopId = profile ? getCachedCurrentWorkshopId(profile) : '';
    const isAdminListening = Boolean(profile && isUserAdmin(profile) && !switchedWorkshopContext);
    if (!activeWorkshopId && !isAdminListening) return;

    const activeTid = activeWorkshopId || 'central';
    const alertedStorageKey = `alshams_alerted_order_ids_${activeTid}`;
    let cancelled = false;
    const seenOrders = new Set<string>();
    try {
      const savedIds = JSON.parse(localStorage.getItem(alertedStorageKey) || '[]');
      if (Array.isArray(savedIds)) {
        savedIds.forEach((id: any) => {
          if (id) seenOrders.add(String(id));
        });
      }
    } catch {}
    const persistSeenOrderId = (id: string) => {
      seenOrders.add(id);
      try {
        localStorage.setItem(alertedStorageKey, JSON.stringify(Array.from(seenOrders).slice(-250)));
      } catch {}
    };
    let realtimeOrdersChannel: ReturnType<typeof supabase.channel> | null = null;
    let pollIntervalId: number | null = null;

    const triggerIncomingOrderAlert = (row: any) => {
      const id = String(row?.id || '').trim();
      if (!id || seenOrders.has(id)) return;
      persistSeenOrderId(id);

      const orderNum = String(row.invoiceNumber || row.order_number || id.slice(0, 8).toUpperCase());
      const customer = String(row.customerName || row.customer_name || 'عميل جديد');
      const total = Number(row.finalTotal ?? row.total_amount ?? 0);

      // Save to Dexie notifications under the artisan's EXACT activeTid so the top Bell icon badge & list update immediately!
      tenantStorage
        .putNotification({
          id: `order_notif_${id}`,
          tenantId: activeTid,
          title: `🛍️ طلب جديد برقم #${orderNum}!`,
          message: `وصل طلب جديد من ${customer} بقيمة ${Math.round(total).toLocaleString('ar-EG')} ج.م — افتح متجرك للمراجعة وتأكيد العربون.`,
          type: 'order',
          isRead: false,
          createdAt: row.createdAt ? Number(row.createdAt) : Date.now(),
        })
        .then(() => {
          loadSearchCacheAndNotifications();
        })
        .catch(() => {});

      notifyNewOrder(orderNum, customer, total).catch(() => {});
      window.dispatchEvent(new CustomEvent('alshams_new_order_received', { detail: row }));
    };

    const pollCloudOrders = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const headers: Record<string, string> = {};
        if (profile?.email) headers['x-user-email'] = profile.email;
        const { data: sessData } = await supabase.auth.getSession().catch(() => ({ data: null }));
        if (sessData?.session?.access_token) {
          headers['Authorization'] = `Bearer ${sessData.session.access_token}`;
        }
        const resolvedOrderWid = profile ? await getCurrentWorkshopId(profile) : activeWorkshopId;
        const queryUrl = isAdminListening
          ? '/api/workshop/orders'
          : `/api/workshop/orders?workshopId=${encodeURIComponent(resolvedOrderWid || activeWorkshopId)}`;
        const res = await fetch(queryUrl, { headers });
        if (!res.ok) return;
        const json: any = await res.json().catch(() => null);
        const list: any[] = Array.isArray(json?.orders) ? json.orders : [];
        const fourteenDaysAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
        list.forEach((o) => {
          const oid = String(o?.id || '').trim();
          if (!oid || seenOrders.has(oid)) return;
          const st = String(o.status || '').toLowerCase();
          const mpSt = String(o.marketplaceStatus || '').toLowerCase();
          const createdTs = Number(o.createdAt || Date.now());
          const isActivePending =
            st === 'pending' ||
            st === 'pending_deposit' ||
            mpSt === 'pending_approval' ||
            createdTs >= Date.now() - 24 * 60 * 60 * 1000;
          if (isActivePending && createdTs >= fourteenDaysAgo) {
            triggerIncomingOrderAlert(o);
          } else {
            persistSeenOrderId(oid);
          }
        });
      } catch {}
    };

    const handleVisiblePoll = () => {
      if (document.visibilityState === 'visible') {
        pollCloudOrders();
      }
    };

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      // 1) Baseline + 45-second reliable cloud poll (Realtime WebSocket delivers instant alerts in <1s)
      pollCloudOrders();
      pollIntervalId = window.setInterval(pollCloudOrders, 45000);
      document.addEventListener('visibilitychange', handleVisiblePoll);

      // 2) Instant Supabase Realtime WebSocket push
      try {
        const channelName = isAdminListening
          ? `alshams-orders-admin-${Date.now()}`
          : `alshams-orders-${activeWorkshopId}`;
        const filterConfig: {
          event: 'INSERT';
          schema: string;
          table: string;
          filter?: string;
        } = {
          event: 'INSERT',
          schema: 'public',
          table: 'marketplace_orders',
        };
        if (!isAdminListening && activeWorkshopId) {
          filterConfig.filter = `workshop_id=eq.${activeWorkshopId}`;
        }

        realtimeOrdersChannel = supabase
          .channel(channelName)
          .on('postgres_changes', filterConfig, (payload: any) => {
            const row = payload?.new;
            if (row?.id) {
              triggerIncomingOrderAlert(row);
            }
          })
          .subscribe();
      } catch (rtErr) {
        console.warn('[Realtime] Deferred orders channel notice:', rtErr);
      }
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (pollIntervalId !== null) window.clearInterval(pollIntervalId);
      document.removeEventListener('visibilitychange', handleVisiblePoll);
      if (realtimeOrdersChannel) {
        supabase.removeChannel(realtimeOrdersChannel).catch(() => {});
      }
    };
  }, [profile?.workshopId, profile?.id, profile?.email, profile?.role, switchedWorkshopContext, loadSearchCacheAndNotifications]);

  // Supplier-scoped B2B supply order notifications (strictly isolated per supplier account)
  useEffect(() => {
    if (!profile || profile.accountRole !== 'supplier') return;
    const supplierId = String(profile.supplierId || profile.workshopId || profile.id || '').trim();
    if (!supplierId || supplierId === '00000000-0000-0000-0000-000000000000') return;

    const activeTid = profile.tenantId || supplierId;
    const alertedKey = `alshams_alerted_supplier_order_ids_${supplierId}`;
    let cancelled = false;
    const seenSupplierOrders = new Set<string>();
    try {
      const saved = JSON.parse(localStorage.getItem(alertedKey) || '[]');
      if (Array.isArray(saved)) {
        saved.forEach((id: any) => {
          if (id) seenSupplierOrders.add(String(id));
        });
      }
    } catch {}

    const persistSeen = (id: string) => {
      seenSupplierOrders.add(id);
      try {
        localStorage.setItem(alertedKey, JSON.stringify(Array.from(seenSupplierOrders).slice(-250)));
      } catch {}
    };

    const triggerSupplierOrderAlert = (order: any) => {
      const oid = String(order?.id || '').trim();
      const rowSupplierId = String(order?.supplierId || order?.supplier_id || '').trim();
      if (!oid || seenSupplierOrders.has(oid)) return;
      if (rowSupplierId && rowSupplierId !== supplierId) return;
      persistSeen(oid);

      const orderCode = String(order.orderNumber || order.order_number || oid.slice(0, 8).toUpperCase());
      const buyer = String(order.workshopName || order.workshop_name || order.customerName || 'ورشة');
      const total = Number(order.totalAmount ?? order.total_amount ?? 0);

      tenantStorage
        .putNotification({
          id: `supplier_order_notif_${oid}`,
          tenantId: activeTid,
          title: `📦 طلب توريد جديد #${orderCode}`,
          message: `وصل طلب توريد من ${buyer} بقيمة ${Math.round(total).toLocaleString('ar-EG')} ج.م — افتح طلبات التوريد للمراجعة.`,
          type: 'order',
          isRead: false,
          createdAt: order.createdAt ? new Date(order.createdAt).getTime() || Date.now() : Date.now(),
        })
        .then(() => {
          loadSearchCacheAndNotifications();
        })
        .catch(() => {});

      notifyNewOrder(orderCode, buyer, total).catch(() => {});
    };

    const pollSupplierOrders = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const orders = await fetchSupplierOrders();
        const fourteenDaysAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
        orders.forEach((o) => {
          const oid = String(o?.id || '').trim();
          if (!oid || seenSupplierOrders.has(oid)) return;
          if (o.supplierId && o.supplierId !== supplierId) return;
          const st = String(o.status || '').toLowerCase();
          const createdTs = o.createdAt ? new Date(o.createdAt).getTime() : Date.now();
          const isActiveNew =
            st === 'pending' ||
            st === 'new' ||
            st === 'submitted' ||
            createdTs >= Date.now() - 24 * 60 * 60 * 1000;
          if (isActiveNew && createdTs >= fourteenDaysAgo) {
            triggerSupplierOrderAlert(o);
          } else {
            persistSeen(oid);
          }
        });
      } catch {}
    };

    let pollId: number | null = null;
    let supplierRtChannel: ReturnType<typeof supabase.channel> | null = null;
    const handleVisible = () => {
      if (document.visibilityState === 'visible') {
        void pollSupplierOrders();
      }
    };

    const initTimer = window.setTimeout(() => {
      if (cancelled) return;
      void pollSupplierOrders();
      pollId = window.setInterval(pollSupplierOrders, 45000);
      document.addEventListener('visibilitychange', handleVisible);
      try {
        supplierRtChannel = supabase
          .channel(`alshams-supplier-orders-${supplierId}-${Date.now()}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'b2b_supply_orders',
              filter: `supplier_id=eq.${supplierId}`,
            },
            (payload: any) => {
              const row = payload?.new;
              if (row?.id && (!row.supplier_id || String(row.supplier_id) === supplierId)) {
                triggerSupplierOrderAlert(row);
              }
            }
          )
          .subscribe();
      } catch {}
    }, 1600);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      if (pollId !== null) window.clearInterval(pollId);
      document.removeEventListener('visibilitychange', handleVisible);
      if (supplierRtChannel) {
        supabase.removeChannel(supplierRtChannel).catch(() => {});
      }
    };
  }, [profile?.accountRole, profile?.supplierId, profile?.workshopId, profile?.id, profile?.tenantId, loadSearchCacheAndNotifications]);

  // Family community chat unread count tracker (feeds AlShamsJewel Web + Android floating badge)
  useEffect(() => {
    if (!profile?.id) {
      setUnreadFamilyMessagesCount(0);
      return;
    }
    const myWorkshopId = profile.workshopId || profile.id || '';
    const myEmail = (profile.email || '').trim().toLowerCase();
    const readKey = `alshams_family_chat_last_read_${(myWorkshopId || myEmail || 'member').toLowerCase()}`;
    let cancelled = false;

    const getLastRead = () => {
      try {
        const raw = localStorage.getItem(readKey);
        const parsed = raw ? Number(raw) : 0;
        return Number.isFinite(parsed) ? parsed : 0;
      } catch {
        return 0;
      }
    };

    const syncFamilyUnread = async () => {
      if (cancelled) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const headers: Record<string, string> = {};
        if (myEmail) headers['x-user-email'] = myEmail;
        if (myWorkshopId) headers['x-workshop-id'] = myWorkshopId;
        const { data: sessData } = await supabase.auth.getSession().catch(() => ({ data: null }));
        if (sessData?.session?.access_token) {
          headers['Authorization'] = `Bearer ${sessData.session.access_token}`;
        }
        const res = await fetchWithTimeout('/api/family/feed', { headers }, 8000);
        if (!res.ok || cancelled) return;
        const data = await res.json().catch(() => null);
        const msgs: any[] = Array.isArray(data?.chatMessages) ? data.chatMessages : [];
        const lastReadTs = getLastRead();
        const unread = msgs.filter((m) => {
          const ts = new Date(m.createdAt || m.created_at || 0).getTime();
          const authorEmail = String(m.authorEmail || m.author_email || '').toLowerCase();
          const msgWid = String(m.workshopId || m.workshop_id || '');
          const isFromMe = (myEmail && authorEmail === myEmail) || (myWorkshopId && msgWid === myWorkshopId);
          return !isFromMe && Number.isFinite(ts) && ts > lastReadTs;
        }).length;
        if (!cancelled) {
          setUnreadFamilyMessagesCount(unread);
        }
      } catch {}
    };

    const onFamilyUnreadEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ count?: number }>).detail;
      if (typeof detail?.count === 'number') {
        setUnreadFamilyMessagesCount(Math.max(0, detail.count));
      }
    };

    window.addEventListener('alshams_family_chat_unread_changed', onFamilyUnreadEvent);

    let rtChannel: ReturnType<typeof supabase.channel> | null = null;
    const initTimer = window.setTimeout(() => {
      if (cancelled) return;
      void syncFamilyUnread();
      try {
        rtChannel = supabase
          .channel(`alshams-family-unread-${myWorkshopId || 'member'}-${Date.now()}`)
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'family_chat_messages' },
            (payload: any) => {
              const row = payload?.new || {};
              const authorEmail = String(row.author_email || '').toLowerCase();
              const msgWid = String(row.workshop_id || '');
              const isFromMe = (myEmail && authorEmail === myEmail) || (myWorkshopId && msgWid === myWorkshopId);
              if (!isFromMe && !cancelled) {
                setUnreadFamilyMessagesCount((prev) => prev + 1);
                const senderName = String(row.author_name || 'عضو من عيلة الشمساوية');
                const preview = String(row.body || row.message || 'رسالة جديدة في شات العيلة').slice(0, 90);
                notifyNewMessage(senderName, preview).catch(() => {});
              }
            }
          )
          .subscribe();
      } catch {}
    }, 2200);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      window.removeEventListener('alshams_family_chat_unread_changed', onFamilyUnreadEvent);
      if (rtChannel) {
        supabase.removeChannel(rtChannel).catch(() => {});
      }
    };
  }, [profile?.id, profile?.workshopId, profile?.email, fetchWithTimeout]);

  // Listen to open permissions modal event & auto-bind Web Push right after native install
  useEffect(() => {
    const handleOpenPermissions = () => {
      setIsPermissionsModalOpen(true);
    };
    const handlePostInstallNotificationsGranted = () => {
      const uid = profile?.workshopId || profile?.id || '';
      if (!uid) return;
      registerServiceWorker()
        .then(() =>
          subscribeToWebPush({
            workshopId: uid,
            email: profile?.email,
            isSuperAdmin: Boolean(profile && isUserAdmin(profile) && !switchedWorkshopContext),
          })
        )
        .catch(() => {});
    };
    window.addEventListener('alshams_open_permissions_modal', handleOpenPermissions);
    window.addEventListener('alshams_notifications_granted_after_install', handlePostInstallNotificationsGranted);
    return () => {
      window.removeEventListener('alshams_open_permissions_modal', handleOpenPermissions);
      window.removeEventListener('alshams_notifications_granted_after_install', handlePostInstallNotificationsGranted);
    };
  }, [profile?.workshopId, profile?.id, profile?.email]);

  useEffect(() => {
    const handleProfileSynced = (e: Event) => {
      const detail = (e as CustomEvent<{
        artistName?: string;
        logoUrl?: string;
        personalAvatar?: string;
        brandName?: string;
        phoneNumber?: string;
        governorate?: string;
        storyText?: string;
        bioHeadline?: string;
        gender?: 'male' | 'female';
        familyNickname?: string;
        skillLevel?: UserProfile['skillLevel'];
        assessmentScore?: number;
      }>).detail;
      if (!detail) return;

      setProfile((prev) => {
        if (!prev) return prev;
        const nextLogo = detail.logoUrl !== undefined ? detail.logoUrl : prev.logoUrl;
        const nextPersonalAvatar =
          detail.personalAvatar !== undefined
            ? detail.personalAvatar
            : detail.logoUrl !== undefined
            ? detail.logoUrl
            : (prev as any).personalAvatar;
        const nextStoreConfig =
          prev.accountRole === 'supplier'
            ? {
                ...(prev.storeConfig || {}),
                ...(detail.phoneNumber !== undefined ? { phone: detail.phoneNumber } : {}),
                ...(detail.governorate !== undefined ? { governorate: detail.governorate } : {}),
                ...(detail.storyText !== undefined ? { description: detail.storyText } : {}),
                ...(detail.bioHeadline !== undefined ? { tagline: detail.bioHeadline } : {}),
              }
            : prev.storeConfig;

        const next: UserProfile = {
          ...prev,
          ...(detail.artistName ? { artistName: detail.artistName } : {}),
          ...(detail.logoUrl !== undefined || detail.personalAvatar !== undefined
            ? {
                logoUrl: nextLogo,
                logo_url: nextLogo,
                logoBase64: nextLogo,
                personalAvatar: nextPersonalAvatar,
              }
            : {}),
          ...(detail.brandName ? { brandName: detail.brandName } : {}),
          ...(detail.phoneNumber !== undefined ? { phoneNumber: detail.phoneNumber } : {}),
          ...(detail.governorate !== undefined ? { governorate: detail.governorate } : {}),
          ...(detail.gender === 'male' || detail.gender === 'female' ? { gender: detail.gender } : {}),
          ...(detail.familyNickname ? { familyNickname: detail.familyNickname } : {}),
          ...(detail.skillLevel ? { skillLevel: detail.skillLevel } : {}),
          ...(typeof detail.assessmentScore === 'number'
            ? { assessmentScore: detail.assessmentScore }
            : {}),
          ...(nextStoreConfig ? { storeConfig: nextStoreConfig } : {}),
        };
        try {
          localStorage.setItem('alshams_profile', JSON.stringify(next));
          tenantStorage.saveProfile(next).catch(() => {});
        } catch {}

        if (prev.accountRole !== 'supplier' && (detail.storyText !== undefined || detail.bioHeadline !== undefined)) {
          const tenantId = prev.workshopId || prev.tenantId || prev.id || '';
          if (tenantId) {
            const existingCfg = getStoredArtisanStoreConfig(tenantId);
            saveStoredArtisanStoreConfig(tenantId, {
              ...existingCfg,
              ...(detail.storyText !== undefined ? { artistStory: detail.storyText } : {}),
              ...(detail.bioHeadline !== undefined ? { workshopTagline: detail.bioHeadline } : {}),
            });
          }
        }
        return next;
      });
    };

    window.addEventListener('alshams_profile_synced', handleProfileSynced);
    return () => window.removeEventListener('alshams_profile_synced', handleProfileSynced);
  }, []);

  // Hydrate personalAvatar from cloud/cache once per logged-in user so the Floating Jewel & profile always show the real photo across Web, Android APK & Desktop
  const activeMemberAvatarKey = profile
    ? String(profile.workshopId || profile.id || profile.email || '').trim()
    : '';
  useEffect(() => {
    if (!activeMemberAvatarKey) return;
    let cancelled = false;
    const applyAvatarToProfile = (avatarUrl?: string | null) => {
      const clean = typeof avatarUrl === 'string' ? avatarUrl.trim() : '';
      if (!clean || cancelled) return;
      setProfile((prev) => {
        if (!prev) return prev;
        if ((prev as any).personalAvatar === clean) return prev;
        const next: UserProfile = {
          ...prev,
          personalAvatar: clean,
          logoUrl: prev.logoUrl || clean,
          logo_url: (prev as any).logo_url || clean,
        } as UserProfile;
        try {
          localStorage.setItem('alshams_profile', JSON.stringify(next));
        } catch {}
        return next;
      });
    };

    const cached = getCachedMemberPersonalProfile(activeMemberAvatarKey, 'owner');
    if (cached?.profile?.personalAvatar || cached?.profile?.brandLogo) {
      applyAvatarToProfile(cached.profile.personalAvatar || cached.profile.brandLogo);
    }

    fetchMemberPersonalProfile(activeMemberAvatarKey, 'owner')
      .then((res) => {
        if (cancelled || !res.success || !res.profile) return;
        const syncedPhoto = res.profile.personalAvatar || res.profile.brandLogo || '';
        if (syncedPhoto) applyAvatarToProfile(syncedPhoto);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeMemberAvatarKey]);

  // Keep UI admin state in sync when Primary Owner updates/suspends roles
  useEffect(() => {
    const handleRolesUpdated = () => {
      setProfile((prev) => {
        if (!prev?.email) return prev;
        const activeAdmin = isEmailActiveAdmin(prev.email);
        const nextRole = activeAdmin
          ? 'superadmin'
          : prev.role === 'admin' || prev.role === 'superadmin'
          ? 'artisan'
          : prev.role;
        if (nextRole === prev.role) return prev;
        const updated = { ...prev, role: nextRole } as UserProfile;
        try {
          localStorage.setItem('alshams_profile', JSON.stringify(updated));
        } catch {}
        return updated;
      });
    };
    window.addEventListener(ADMIN_ROLES_UPDATED_EVENT, handleRolesUpdated);
    return () => window.removeEventListener(ADMIN_ROLES_UPDATED_EVENT, handleRolesUpdated);
  }, []);

  const [erpSelectedBranchId, setErpSelectedBranchId] = useState<string | undefined>(undefined);
  const [lockedTerminal, setLockedTerminal] = useState<LockedTerminalConfig | null>(() =>
    getLockedTerminalConfig()
  );

  useEffect(() => {
    const syncKioskLock = () => setLockedTerminal(getLockedTerminalConfig());
    window.addEventListener(KIOSK_LOCK_CHANGED_EVENT, syncKioskLock);
    window.addEventListener('storage', syncKioskLock);
    return () => {
      window.removeEventListener(KIOSK_LOCK_CHANGED_EVENT, syncKioskLock);
      window.removeEventListener('storage', syncKioskLock);
    };
  }, []);

  // Navigation handlers with real clean URL per page + browser history support
  const syncViewUrl = useCallback((targetView: ActiveView, push = true) => {
    if (typeof window === 'undefined') return;
    const nextPath = getPathForView(targetView);
    const currentFull = `${window.location.pathname || '/'}${window.location.hash || ''}`;
    if (currentFull !== nextPath) {
      try {
        if (push) {
          window.history.pushState({ alshamsView: targetView }, '', nextPath);
        } else {
          window.history.replaceState({ alshamsView: targetView }, '', nextPath);
        }
      } catch {}
    }
    const customTitle = uiLayoutConfig.pageOverrides?.[targetView]?.title || VIEW_TITLES[targetView];
    if (customTitle && typeof document !== 'undefined') {
      document.title =
        targetView === 'home'
          ? 'منظومة الشمساوية | منظومة سحابية متكاملة'
          : `${customTitle} | منظومة الشمساوية`;
    }
  }, [uiLayoutConfig.pageOverrides]);

  const navigateTo = useCallback(
    (view: ActiveView) => {
      if (view === activeView) return;
      setHistoryStack((prev) => [...prev, activeView]);
      setActiveView(view);
      syncViewUrl(view, true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activeView, syncViewUrl]
  );

  const handleNavigateToCatalog = useCallback(
    (tab?: 'catalog' | 'store' | 'direct_product') => {
      if (tab === 'store') {
        setOpenDirectProductOnCatalogEnter(false);
        setArtisanStoreInitialTab('products');
        navigateTo('my_store');
        return;
      }
      if (tab === 'direct_product') {
        setOpenDirectProductOnCatalogEnter(true);
        setCatalogInitialTab('catalog');
        navigateTo('catalog');
        return;
      }
      setOpenDirectProductOnCatalogEnter(false);
      setCatalogInitialTab('catalog');
      navigateTo('catalog');
    },
    [navigateTo]
  );

  const handleNavigateToUnifiedMaterials = useCallback(() => {
    if (profile && isUserAdmin(profile) && !switchedWorkshopContext) {
      setAdminInitialTab('unified_materials');
      setAdminNavNonce((n) => n + 1);
      navigateTo('admin');
      return;
    }
    setOpenUnifiedPickerOnEnter(true);
    if (profile?.accountRole === 'supplier') {
      navigateTo('supplier_catalog');
    } else {
      navigateTo('materials');
    }
  }, [profile, switchedWorkshopContext, navigateTo]);

  const handleNavigateToWorkOrders = useCallback(
    (mode?: string) => {
      if (mode === 'create' || mode === 'issue' || mode === 'receive') {
        setWorkOrdersInitialStage(mode);
      } else {
        setWorkOrdersInitialStage(undefined);
      }
      navigateTo('work_orders');
    },
    [navigateTo]
  );

  // Listen to custom navigation events from Shamousa or other components
  useEffect(() => {
    const handleOpenView = (e: Event) => {
      const customEvent = e as CustomEvent<{ view?: string; branchId?: string }>;
      const view = customEvent.detail?.view;
      if (customEvent.detail?.branchId) {
        setErpSelectedBranchId(customEvent.detail.branchId);
      }
      if (view === 'marketplace') {
        navigateTo('marketplace');
        return;
      }
      if (view === 'store') {
        if (profile?.accountRole === 'supplier') {
          setIsSupplierStoreModalOpen(true);
        } else {
          handleOpenArtisanStore('products');
        }
        return;
      }
      if (view === 'my_orders') {
        if (profile?.accountRole === 'supplier') {
          navigateTo('supplier_orders');
        } else {
          handleOpenArtisanStore('orders');
        }
        return;
      }
      if (view === 'unified_materials' || view === 'nav_unified_materials' || view === 'sup_unified_materials') {
        handleNavigateToUnifiedMaterials();
        return;
      }
      if (view && VIEW_TITLES[view as ActiveView]) {
        navigateTo(view as ActiveView);
      }
    };

    window.addEventListener('alshams_open_view', handleOpenView);
    return () => window.removeEventListener('alshams_open_view', handleOpenView);
  }, [activeView, profile?.accountRole, handleNavigateToUnifiedMaterials, navigateTo]);

  // Listen to quick purchase invoice requests from Shamousa or other widgets
  useEffect(() => {
    const handleQuickPurchase = (e: Event) => {
      const customEvent = e as CustomEvent<{
        materialId: string;
        materialName?: string;
        supplierId?: string;
        unitCost?: number;
        unitName?: string;
        quantity?: number;
      }>;
      if (customEvent.detail) {
        handleOpenPurchaseForMaterial(customEvent.detail);
      }
    };

    window.addEventListener('alshams_quick_purchase', handleQuickPurchase);
    return () => window.removeEventListener('alshams_quick_purchase', handleQuickPurchase);
  }, [handleOpenPurchaseForMaterial]);

  const navigateBack = useCallback(() => {
    if (historyStack.length > 0) {
      const previous = historyStack[historyStack.length - 1];
      setHistoryStack((prev) => prev.slice(0, -1));
      setActiveView(previous);
      syncViewUrl(previous, true);
      window.dispatchEvent(new CustomEvent('alshams_reset_subview'));
    } else {
      window.dispatchEvent(new CustomEvent('alshams_reset_subview'));
      if (activeView !== 'home') {
        setActiveView('home');
        syncViewUrl('home', true);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [historyStack, activeView, syncViewUrl]);

  // Listen to store opening events (with optional targeted order ID / tab)
  useEffect(() => {
    const handleOpenStore = (e: Event) => {
      if (profile?.accountRole === 'supplier') {
        setIsSupplierStoreModalOpen(true);
        return;
      }
      const customEvent = e as CustomEvent<{
        orderId?: string;
        tab?: 'products' | 'appearance' | 'promotions' | 'orders' | 'qr';
      }>;
      if (customEvent.detail?.orderId) {
        setSelectedStoreOrderId(customEvent.detail.orderId);
        navigateTo('my_orders');
      } else if (customEvent.detail?.tab === 'orders') {
        setSelectedStoreOrderId(undefined);
        navigateTo('my_orders');
      } else {
        setSelectedStoreOrderId(undefined);
        setArtisanStoreInitialTab(customEvent.detail?.tab || 'products');
        navigateTo('my_store');
      }
    };

    window.addEventListener('alshams_open_store', handleOpenStore);
    return () => window.removeEventListener('alshams_open_store', handleOpenStore);
  }, [profile?.accountRole, navigateTo]);

  const goHome = useCallback(() => {
    window.dispatchEvent(new CustomEvent('alshams_reset_subview'));
    syncViewUrl('home', true);
    if (isSuperAdminMode) {
      setAdminInitialTab('home');
      setAdminNavNonce((n) => n + 1);
    }
    if (activeView === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setHistoryStack((prev) => [...prev, activeView]);
    setActiveView('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeView, isSuperAdminMode, syncViewUrl]);

  // Handlers for exporting to calculator from Falcon AI or Archive
  const handleSelectRecordToLoad = (record: SavedProductRecord) => {
    setCalculatorInitialRecord(record);
    navigateTo('calculator');
  };

  const handleOpenWhatsAppShare = (record: SavedProductRecord) => {
    setQuoteRecord(record);
    setIsQuoteDrawerOpen(true);
  };

  const handleApplyCategoryFromAI = (category: CraftCategory) => {
    setCurrentCategory(category);
    navigateTo('calculator');
  };

  const handleApplyEstimatedLaborWage = (wage: number, hours: number) => {
    if (profile) {
      const updated: any = { ...profile, hourlyRate: hours > 0 ? Math.round(wage / hours) : 35 };
      setProfile(updated);
      localStorage.setItem('alshams_profile', JSON.stringify(updated));
    }
    navigateTo('calculator');
  };

  const handleTransferNotesToCalculator = (notes: string) => {
    setCalculatorExternalNotes(notes);
    navigateTo('calculator');
  };

  const handleExportStructuredToCalculator = (data: StructuredCalculatorExport) => {
    // Notes are embedded directly inside synthesizedRecord.input.personalNotes (avoid duplicate append)
    setCalculatorExternalNotes(null);
    if (data.category) setCurrentCategory(data.category as CraftCategory);

    const resolvedCraftId = (data as any).craftId || profile?.selectedCrafts?.[0] || 'macrame';
    const resolvedSectionId = (data as any).mainSectionId || getMainSectionForCraft(resolvedCraftId);
    const safeCategory = (data.category as CraftCategory) || currentCategory || 'جدارية';
    const prodName = data.productName || 'مشغولة يدوية بتصميم خاص';
    const hours = Number(data.hours) || 3;
    const wage = Number(data.laborWage) || 120;
    const hourly = hours > 0 ? Math.round(wage / hours) : 45;
    const weight = Number(data.weightKg) || 0.8;
    const priceKg = Number(data.pricePerKg) || 180;
    const cordCost = Math.round(weight * priceKg);

    const extraMats = data.extraMaterials && data.extraMaterials.length > 0
      ? data.extraMaterials
      : [
          {
            id: 'mat_base_' + Date.now(),
            name: 'قاعدة / خامة دعم مساعدة',
            unit: 'قطعة',
            unitPrice: 40,
            quantity: 1,
            totalCost: 40,
          },
          {
            id: 'mat_acc_' + Date.now(),
            name: 'إكسسوارات وتشطيب وتغليف',
            unit: 'طقم',
            unitPrice: 25,
            quantity: 1,
            totalCost: 25,
          },
        ];

    const extraMatsCost = extraMats.reduce((acc, m) => acc + (m.totalCost || 0), 0);
    const directMaterials = cordCost + extraMatsCost;
    const costPrice = data.costPrice || (directMaterials + wage + 15 + 10 + 15);
    const wholesalePrice = data.wholesalePrice || data.minMarketPrice || Math.round(costPrice * 1.3);
    const retailPrice = data.retailPrice || data.recommendedFairPrice || Math.round(costPrice * 1.6);

    const inferredShape =
      Number(data.diameterCm) > 0
        ? 'cylinder'
        : Number(data.sideHeightCm) > 0
          ? 'rectangle'
          : 'flat';

    const synthesizedRecord: SavedProductRecord = {
      id: 'calc_export_' + Date.now(),
      workshopId: (profile as any)?.workshopId || undefined,
      tenantId: (profile as any)?.tenantId || undefined,
      productName: prodName,
      productCode: 'SH-' + Math.floor(1000 + Math.random() * 9000),
      mainSectionId: resolvedSectionId,
      craftId: resolvedCraftId,
      category: safeCategory,
      costPrice,
      retailPrice,
      wholesalePrice,
      imageUrl: data.imageUrl,
      isCatalogVisible: false,
      inStore: false,
      isPublishedInStore: false,
      inMarket: false,
      marketStatus: 'none',
      currentStock: 0,
      isActive: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      input: {
        category: safeCategory,
        productName: prodName,
        craftId: resolvedCraftId,
        mainSectionId: resolvedSectionId,
        pricingMode: 'margin',
        shape3D: inferredShape,
        widthCm: Number(data.widthCm) || 40,
        diameterCm: Number(data.diameterCm) || 0,
        baseDiameterCm: Number(data.diameterCm) || 0,
        sideHeightCm: Number(data.sideHeightCm) || 0,
        totalLengthCm: Number(data.heightCm) || 50,
        fringeLengthCm: Number(data.fringeLengthCm) || 0,
        cordTypeId: data.cordTypeId || 'cotton_braided',
        cordThicknessMm: Number(data.cordThicknessMm) || 4,
        pricePerKg: priceKg,
        curtainRodCost: 0,
        cushionCoverCost: 0,
        fiberCost: 0,
        bagAccessoriesCost: 0,
        extraMaterials: extraMats,
        laborWage: wage,
        productionHours: hours,
        hourlyRateOverride: hourly,
        profitMarginPercent: 35,
        packagingCost: 20,
        transitFees: 10,
        adminExpensesShare: 15,
        personalNotes: data.notes || '',
      },
      output: {
        baseStrandsCount: 0,
        workingCordsCount: 0,
        singleStrandLengthCm: 0,
        totalYarnLengthMeters: Math.round(weight * 150),
        totalWeightKg: weight,
        totalWeightGrams: Math.round(weight * 1000),
        yarnCost: cordCost,
        extraMaterialsTotalCost: extraMatsCost,
        totalDirectMaterialsCost: directMaterials,
        laborWage: wage,
        packagingCost: 20,
        transitFees: 10,
        adminExpensesShare: 15,
        finalSellingPrice: retailPrice,
        insulatedProfitAmount: retailPrice - costPrice,
        isOverridden: { strands: false, strandLength: false, weight: false },
      },
    };

    setCalculatorInitialRecord(synthesizedRecord);
    navigateTo('calculator');
  };

  const handleLogout = async () => {
    await unsubscribeFromWebPush().catch(() => {});
    await supabase.auth.signOut();
    localStorage.removeItem('alshams_profile');
    localStorage.removeItem('alshams_supplier_profile');
    setProfile(null);
    setActiveView('home');
    setIsSidebarOpen(false);
  };

  // Comprehensive Hash and Path routing for Public Storefronts, Shareable Product Landings, and Central Marketplaces
  const parseAppRoute = (): {
    type:
      | 'app'
      | 'landing'
      | 'market'
      | 'store'
      | 'product'
      | 'suppliers_market'
      | 'supplier_store'
      | 'client_portal'
      | 'free_calculator'
      | 'package_funnel'
      | 'about'
      | 'member_profile';
    slug?: string;
    productId?: string;
    funnelRole?: 'artisan' | 'supplier';
    funnelKey?: 'falcon' | 'shamousa';
  } => {
    if (typeof window === 'undefined') return { type: 'app' };
    const pathname = window.location.pathname || '';
    const hash = window.location.hash || '';
    const rawSearch = window.location.search || '';

    // 0000. Explicit Public Landing Page Route (/landing, /welcome, /صفحة-الهبوط, ?landing=1, #/landing)
    let decodedPath = pathname;
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {}
    if (
      /^\/(?:landing|home-landing|welcome|صفحة-الهبوط)(?:\/|$)/i.test(decodedPath) ||
      /^#\/?(?:landing|home-landing|welcome)(?:\/|$)/i.test(hash) ||
      /[?&]landing=1(?:&|$)/i.test(rawSearch)
    ) {
      return { type: 'landing' };
    }

    // 000. Dedicated About Us / Our Story Page (/about, /about-us, /our-story, /story, /من-نحن)
    if (
      /^\/(?:about|about-us|our-story|story|من-نحن)(?:\/|$)/i.test(decodedPath) ||
      /^#\/?(?:about|about-us|our-story|story)(?:\/|$)/i.test(hash)
    ) {
      return { type: 'about' };
    }

    // 0. Free Interactive Public Pricing Calculator (/free-calculator)
    if (
      /^\/(?:free-calculator|calculator-free|pricing-calculator)(?:\/|$)/i.test(pathname) ||
      /^#\/?(?:free-calculator|calculator-free)(?:\/|$)/i.test(hash)
    ) {
      return { type: 'free_calculator' };
    }

    // 0a-funnel. Standalone AI Funnel Pages (/go/falcon, /go/shamousa)
    if (/^\/go\/falcon(?:\/|$)/i.test(pathname) || /^#\/?go\/falcon(?:\/|$)/i.test(hash)) {
      return { type: 'package_funnel', funnelKey: 'falcon' };
    }
    if (/^\/go\/shamousa(?:\/|$)/i.test(pathname) || /^#\/?go\/shamousa(?:\/|$)/i.test(hash)) {
      return { type: 'package_funnel', funnelKey: 'shamousa' };
    }

    // 0b-funnel. Dedicated Package Funnel Landing Pages (/go/artisan/:slug, /go/supplier/:slug)
    const funnelPathMatch = pathname.match(/^\/go\/(artisan|supplier)\/([^/?#]+)(?:\/|$)/i);
    if (funnelPathMatch) {
      const role = funnelPathMatch[1].toLowerCase() === 'supplier' ? 'supplier' : 'artisan';
      let slug = funnelPathMatch[2];
      try { slug = decodeURIComponent(slug); } catch {}
      return { type: 'package_funnel', funnelRole: role, slug };
    }
    const funnelHashMatch = hash.match(/^#\/?go\/(artisan|supplier)\/([^/?#]+)(?:\/|$)/i);
    if (funnelHashMatch) {
      const role = funnelHashMatch[1].toLowerCase() === 'supplier' ? 'supplier' : 'artisan';
      let slug = funnelHashMatch[2];
      try { slug = decodeURIComponent(slug); } catch {}
      return { type: 'package_funnel', funnelRole: role, slug };
    }

    // 0. Dedicated Personal/Role Auth Routes (/login, /signup, /w/:slug/login, /supplier/:slug/login)
    if (
      /^\/(?:w|store|s|artist|supplier|sup)\/[^/?#]+\/login(?:\/|$)/i.test(pathname) ||
      /^\/(?:login|signup|register|auth)(?:\/(?:artisan|workshop|supplier))?(?:\/|$)/i.test(pathname)
    ) {
      return { type: 'app' };
    }

    // 00. Dedicated Client Portal & Login Sub-URL (/c/:slug, /client/:slug, /c/:slug/login, /login/client)
    const clientPathMatch = pathname.match(/^\/(?:c|client)\/([^/?#]+)(?:\/login)?(?:\/|$)/i);
    if (clientPathMatch) {
      try {
        return { type: 'client_portal', slug: decodeURIComponent(clientPathMatch[1]) };
      } catch {
        return { type: 'client_portal', slug: clientPathMatch[1] };
      }
    }
    const clientHashMatch = hash.match(/^#\/?(?:c|client)\/([^/?#]+)(?:\/login)?(?:\/|$)/i);
    if (clientHashMatch) {
      try {
        return { type: 'client_portal', slug: decodeURIComponent(clientHashMatch[1]) };
      } catch {
        return { type: 'client_portal', slug: clientHashMatch[1] };
      }
    }
    if (
      /^\/(?:login\/client|client-portal|clients-portal|track-order)(?:\/|$)/i.test(pathname) ||
      /^#\/?(?:login\/client|client-portal)(?:\/|$)/i.test(hash)
    ) {
      return { type: 'client_portal' };
    }

    // 0a. Standalone Shareable Product Landing Page (/product/:id, /p/:id, #/product/:id)
    const prodPathMatch = pathname.match(/^\/(?:product|p)\/([^/?#]+)/i);
    if (prodPathMatch) {
      try {
        return { type: 'product', productId: decodeURIComponent(prodPathMatch[1]) };
      } catch {
        return { type: 'product', productId: prodPathMatch[1] };
      }
    }
    const prodHashMatch = hash.match(/^#\/?(?:product|p)\/([^/?#]+)/i);
    if (prodHashMatch) {
      try {
        return { type: 'product', productId: decodeURIComponent(prodHashMatch[1]) };
      } catch {
        return { type: 'product', productId: prodHashMatch[1] };
      }
    }

    // 0b. Suppliers B2B Marketplace (/suppliers-market, /#/suppliers-market)
    if (
      /^\/suppliers-market(?:\/|$)/i.test(pathname) ||
      /^#\/?suppliers-market(?:\/|$)/i.test(hash)
    ) {
      return { type: 'suppliers_market' };
    }

    // 0c. Direct Supplier Public Storefront (/supplier/:slug, /sup/:slug or /#/supplier/:slug)
    const supPathMatch = pathname.match(/^\/(?:supplier|sup)\/([^/?#]+)/i);
    if (supPathMatch) {
      try {
        return { type: 'supplier_store', slug: decodeURIComponent(supPathMatch[1]) };
      } catch {
        return { type: 'supplier_store', slug: supPathMatch[1] };
      }
    }
    const supHashMatch = hash.match(/^#\/?(?:supplier|sup)\/([^/?#]+)/i);
    if (supHashMatch) {
      try {
        return { type: 'supplier_store', slug: decodeURIComponent(supHashMatch[1]) };
      } catch {
        return { type: 'supplier_store', slug: supHashMatch[1] };
      }
    }

    // 1. Central Marketplace (/market, /marketplace, /#/market, #market)
    if (
      /^\/(?:market|marketplace)(?:\/|$)/i.test(pathname) ||
      /^#\/?(?:market|marketplace)(?:\/|$)/i.test(hash)
    ) {
      return { type: 'market' };
    }

    // 1b. Public Member Personal Profile (/u/:slug, /profile/:slug, /member/:slug)
    const memberPathMatch = pathname.match(/^\/(?:u|profile|member)\/([^/?#]+)/i);
    if (memberPathMatch) {
      try {
        return { type: 'member_profile', slug: decodeURIComponent(memberPathMatch[1]) };
      } catch {
        return { type: 'member_profile', slug: memberPathMatch[1] };
      }
    }
    const memberHashMatch = hash.match(/^#\/?(?:u|profile|member)\/([^/?#]+)/i);
    if (memberHashMatch) {
      try {
        return { type: 'member_profile', slug: decodeURIComponent(memberHashMatch[1]) };
      } catch {
        return { type: 'member_profile', slug: memberHashMatch[1] };
      }
    }

    // 2. Individual Artisan Store & Catalog via Path (/store/:slug, /catalog/:slug, /w/:slug, /artist/:slug, /s/:slug)
    const pathMatch = pathname.match(/^\/(?:store|catalog|w|artist|s)\/([^/?#]+)/i);
    if (pathMatch) {
      try {
        return { type: 'store', slug: decodeURIComponent(pathMatch[1]) };
      } catch {
        return { type: 'store', slug: pathMatch[1] };
      }
    }

    // 3. Individual Artisan Store & Catalog via Hash (/#/store/:slug, #/catalog/:slug, #/w/:slug or #store/:slug)
    const hashMatch = hash.match(/^#\/?(?:store|catalog|w|artist|s)\/([^/?#]+)/i);
    if (hashMatch) {
      try {
        return { type: 'store', slug: decodeURIComponent(hashMatch[1]) };
      } catch {
        return { type: 'store', slug: hashMatch[1] };
      }
    }

    // 4. Query Params Support (?product=..., ?market=1, ?tab=market, ?store=..., ?supplier=..., ?client=...)
    const search = window.location.search || '';
    if (search) {
      try {
        const params = new URLSearchParams(search);
        const clientParam = params.get('client') || params.get('c');
        if (clientParam) {
          try {
            return { type: 'client_portal', slug: decodeURIComponent(clientParam) };
          } catch {
            return { type: 'client_portal', slug: clientParam };
          }
        }
        const productParam = params.get('product');
        if (productParam) {
          try {
            return { type: 'product', productId: decodeURIComponent(productParam) };
          } catch {
            return { type: 'product', productId: productParam };
          }
        }
        if (
          params.get('suppliers_market') === '1' ||
          params.get('view') === 'suppliers-market'
        ) {
          return { type: 'suppliers_market' };
        }
        const supplierParam = params.get('supplier');
        if (supplierParam) {
          try {
            return { type: 'supplier_store', slug: decodeURIComponent(supplierParam) };
          } catch {
            return { type: 'supplier_store', slug: supplierParam };
          }
        }
        if (params.get('market') === '1' || params.get('tab') === 'market' || params.get('view') === 'market') {
          return { type: 'market' };
        }
        const storeParam = params.get('store') || params.get('artisan');
        if (storeParam) {
          try {
            return { type: 'store', slug: decodeURIComponent(storeParam) };
          } catch {
            return { type: 'store', slug: storeParam };
          }
        }
      } catch {}
    }

    return { type: 'app' };
  };

  const [activeRoute, setActiveRoute] = useState(parseAppRoute);

  useEffect(() => {
    const onOpenThemeStore = () => {
      setActiveRoute((prev) => {
        if (prev.type !== 'app') {
          navigateCleanPath('/');
          return { type: 'app' };
        }
        return prev;
      });
      setIsGlobalThemeStoreOpen(true);
    };
    window.addEventListener('alshams_open_theme_store', onOpenThemeStore);
    return () => window.removeEventListener('alshams_open_theme_store', onOpenThemeStore);
  }, []);

  const applyStoreThemeFromGlobalModal = async (
    nextThemeId: StorefrontThemeId,
    options?: { openStudio?: boolean; overrides?: any }
  ) => {
    if (!profile) return;
    const isSup = (profile as any)?.accountRole === 'supplier';
    const spec = resolveStorefrontTheme(nextThemeId);
    const cleanOverrides = options?.overrides ?? {};
    const themeCols = (spec.defaultLayoutCols || 2) as 1 | 2 | 3;
    try {
      let cloudSynced = false;
      let syncError = '';
      if (isSup) {
        const cachedRaw = localStorage.getItem('alshams_supplier_profile');
        let supObj: any = null;
        try {
          if (cachedRaw) supObj = JSON.parse(cachedRaw);
        } catch {}
        const nextStoreConfig = {
          ...(supObj?.storeConfig || (profile as any)?.storeConfig || {}),
          themePreset: nextThemeId,
          customThemeOverrides: cleanOverrides,
          layoutCols: themeCols,
        };
        const res = await updateSupplierStoreConfig(nextStoreConfig);
        cloudSynced = Boolean(res.success && res.supplier);
        syncError = res.error || '';
        if (res.success && res.supplier) {
          localStorage.setItem('alshams_supplier_profile', JSON.stringify(res.supplier));
          window.dispatchEvent(new CustomEvent('alshams_supplier_profile_updated', { detail: res.supplier }));
        }
      } else {
        const wid = profile.tenantId || profile.workshopId || profile.id || '';
        const currentCfg = getStoredArtisanStoreConfig(wid);
        const nextCfg = {
          ...currentCfg,
          themePreset: nextThemeId,
          customThemeOverrides: cleanOverrides,
        };
        saveStoredArtisanStoreConfig(wid, nextCfg);
        try {
          const curLayout = getLocalWorkshopStoreLayout(wid);
          await saveWorkshopStoreLayout(wid, themeCols, curLayout.productOrder || [], profile.email);
        } catch {}
        const res = await saveArtisanStoreConfigCloud(wid, nextCfg, profile.email);
        cloudSynced = Boolean(res.cloudSynced);
        syncError = res.error || '';
      }
      setGlobalThemeStoreToast(
        cloudSynced
          ? 'تمت المزامنة سحابياً ✅ — السمة ظاهرة للعملاء الآن!'
          : `محفوظ عندك فقط، جارٍ الإرسال...${syncError ? ` (${syncError})` : ''}`
      );
      window.setTimeout(() => setGlobalThemeStoreToast(null), cloudSynced ? 3200 : 5000);
      if (options?.openStudio) {
        setIsGlobalThemeStoreOpen(false);
        navigateTo('my_store_studio');
      }
    } catch {
      setGlobalThemeStoreToast('محفوظ عندك فقط، جارٍ الإرسال عند استقرار الاتصال...');
      window.setTimeout(() => setGlobalThemeStoreToast(null), 3500);
    }
  };

  useEffect(() => {
    const handleRouteNav = () => {
      const parsed = parseAppRoute();
      setActiveRoute(parsed);
      if (parsed.type === 'app' && typeof window !== 'undefined') {
        const authMatch = resolveAuthRoute(
          window.location.pathname || '/',
          window.location.search || '',
          window.location.hash || ''
        );
        if (authMatch) {
          setAuthGatewayMode(authMatch.mode);
          setAuthRegisterRole(authMatch.role);
          setPortalAuthSlug(authMatch.accountSlug);
          setShowAuthGateway(true);
          return;
        }
        const resolved = resolveViewFromPath(
          window.location.pathname || '/',
          window.location.search || '',
          window.location.hash || ''
        );
        if (resolved && VIEW_TITLES[resolved as ActiveView]) {
          setActiveView(resolved as ActiveView);
        } else {
          setActiveView('home');
        }
      }
    };
    window.addEventListener('hashchange', handleRouteNav);
    window.addEventListener('popstate', handleRouteNav);
    return () => {
      window.removeEventListener('hashchange', handleRouteNav);
      window.removeEventListener('popstate', handleRouteNav);
    };
  }, []);

  // Helper for navigating cleanly to any funnel / market / calculator / about path without full reload
  const openFunnelPathCleanly = (targetPath: string) => {
    const clean = (targetPath || '/').startsWith('/') ? targetPath : `/${targetPath}`;
    navigateCleanPath(clean);
    setActiveRoute(parseAppRoute());
  };

  // Render Dedicated About Us / Our Story Page (/about, /about-us, /our-story)
  if (activeRoute.type === 'about') {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <AboutUsPage
          isDarkMode={isDarkMode}
          onToggleTheme={handleToggleTheme}
          onJoinFamily={() => {
            if (profile) {
              navigateCleanPath('/');
              setActiveRoute({ type: 'app' });
              setActiveView('home');
              return;
            }
            setAuthRegisterRole('artisan');
            setAuthGatewayMode('signup');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath('/signup');
            setActiveRoute({ type: 'app' });
          }}
          onJoinSupplier={() => {
            if (profile) {
              navigateCleanPath('/');
              setActiveRoute({ type: 'app' });
              setActiveView('home');
              return;
            }
            setAuthRegisterRole('supplier');
            setAuthGatewayMode('signup');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath('/signup/supplier');
            setActiveRoute({ type: 'app' });
          }}
          onOpenLogin={() => {
            if (profile) {
              navigateCleanPath('/');
              setActiveRoute({ type: 'app' });
              setActiveView('home');
              return;
            }
            setAuthGatewayMode('login');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath('/login');
            setActiveRoute({ type: 'app' });
          }}
          onOpenMarket={() => {
            navigateCleanPath('/market');
            setActiveRoute({ type: 'market' });
          }}
          onOpenSuppliersMarket={() => {
            navigateCleanPath('/suppliers-market');
            setActiveRoute({ type: 'suppliers_market' });
          }}
          onOpenFreeCalculator={() => {
            navigateCleanPath('/free-calculator');
            setActiveRoute({ type: 'free_calculator' });
          }}
          onOpenFunnelPath={openFunnelPathCleanly}
          onGoHome={() => {
            navigateCleanPath('/');
            setActiveRoute({ type: 'app' });
            setActiveView('home');
          }}
        />
      </Suspense>
    );
  }

  // Render Free Public Interactive Pricing Calculator (/free-calculator)
  if (activeRoute.type === 'free_calculator') {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <FreePublicPricingCalculatorPage
          isDarkMode={isDarkMode}
          onToggleTheme={handleToggleTheme}
          onStartSignupWithIntent={(role) => {
            if (profile) {
              navigateCleanPath('/');
              setActiveRoute({ type: 'app' });
              setActiveView('calculator');
              return;
            }
            setAuthRegisterRole(role);
            setAuthGatewayMode('signup');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath(role === 'supplier' ? '/signup/supplier' : '/signup');
            setActiveRoute({ type: 'app' });
          }}
          onOpenLogin={() => {
            if (profile) {
              navigateCleanPath('/');
              setActiveRoute({ type: 'app' });
              setActiveView('home');
              return;
            }
            setAuthGatewayMode('login');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath('/login');
            setActiveRoute({ type: 'app' });
          }}
          onGoHome={() => {
            navigateCleanPath('/');
            setActiveRoute({ type: 'app' });
            setActiveView('home');
          }}
          onOpenMarket={() => {
            navigateCleanPath('/market');
            setActiveRoute({ type: 'market' });
          }}
          onOpenSuppliersMarket={() => {
            navigateCleanPath('/suppliers-market');
            setActiveRoute({ type: 'suppliers_market' });
          }}
          onOpenAbout={() => openFunnelPathCleanly('/about')}
          onOpenFunnelPath={openFunnelPathCleanly}
        />
      </Suspense>
    );
  }

  // Render Live Public Landing Page explicitly via /landing (accessible even while signed in!)
  if (activeRoute.type === 'landing') {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <LandingPage
          onOpenLogin={() => {
            if (profile) {
              navigateCleanPath('/');
              setActiveRoute({ type: 'app' });
              setActiveView('home');
              return;
            }
            setAuthRegisterRole('artisan');
            setAuthGatewayMode('login');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath('/login');
            setActiveRoute({ type: 'app' });
          }}
          onOpenRegister={() => {
            if (profile) {
              navigateCleanPath('/');
              setActiveRoute({ type: 'app' });
              setActiveView('home');
              return;
            }
            setAuthRegisterRole('artisan');
            setAuthGatewayMode('signup');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath('/signup');
            setActiveRoute({ type: 'app' });
          }}
          onOpenRegisterSupplier={() => {
            if (profile) {
              navigateCleanPath('/');
              setActiveRoute({ type: 'app' });
              setActiveView('home');
              return;
            }
            setAuthRegisterRole('supplier');
            setAuthGatewayMode('signup');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath('/signup/supplier');
            setActiveRoute({ type: 'app' });
          }}
          onOpenMarketplace={() => {
            navigateCleanPath('/market');
            setActiveRoute({ type: 'market' });
          }}
          onOpenSuppliersMarket={() => {
            navigateCleanPath('/suppliers-market');
            setActiveRoute({ type: 'suppliers_market' });
          }}
          onOpenAbout={() => openFunnelPathCleanly('/about')}
          onOpenStore={(slug) => {
            navigateCleanPath(`/store/${encodeURIComponent(slug)}`);
            setActiveRoute({ type: 'store', slug });
          }}
          onOpenSupplierStore={(slug) => {
            navigateCleanPath(`/supplier/${encodeURIComponent(slug)}`);
            setActiveRoute({ type: 'supplier_store', slug });
          }}
          isDarkMode={isDarkMode}
          onToggleTheme={handleToggleTheme}
        />
      </Suspense>
    );
  }

  // Render Dedicated Modular Package & AI Funnel Pages (/go/artisan/:slug, /go/supplier/:slug, /go/falcon, /go/shamousa)
  if (activeRoute.type === 'package_funnel') {
    const resolvedFunnel =
      activeRoute.funnelKey === 'falcon'
        ? STANDALONE_FUNNELS_CATALOG.falcon
        : activeRoute.funnelKey === 'shamousa'
        ? STANDALONE_FUNNELS_CATALOG.shamousa
        : activeRoute.funnelRole && activeRoute.slug
        ? getPackageFunnelBySlug(activeRoute.funnelRole, activeRoute.slug)
        : undefined;

    if (resolvedFunnel) {
      return (
        <Suspense fallback={<AppScreenFallback />}>
          <PackageFunnelLandingPage
            funnel={resolvedFunnel}
            isDarkMode={isDarkMode}
            onToggleTheme={handleToggleTheme}
            onStartSignupWithIntent={(role) => {
              if (profile) {
                navigateCleanPath('/');
                setActiveRoute({ type: 'app' });
                setActiveView('home');
                return;
              }
              setAuthRegisterRole(role);
              setAuthGatewayMode('signup');
              setPortalAuthSlug(undefined);
              setShowAuthGateway(true);
              navigateCleanPath(role === 'supplier' ? '/signup/supplier' : '/signup');
              setActiveRoute({ type: 'app' });
            }}
            onOpenLogin={() => {
              if (profile) {
                navigateCleanPath('/');
                setActiveRoute({ type: 'app' });
                setActiveView('home');
                return;
              }
              setAuthGatewayMode('login');
              setPortalAuthSlug(undefined);
              setShowAuthGateway(true);
              navigateCleanPath('/login');
              setActiveRoute({ type: 'app' });
            }}
            onOpenFreeCalculator={() => {
              navigateCleanPath('/free-calculator');
              setActiveRoute({ type: 'free_calculator' });
            }}
            onOpenMarket={() => {
              navigateCleanPath('/market');
              setActiveRoute({ type: 'market' });
            }}
            onOpenSuppliersMarket={() => {
              navigateCleanPath('/suppliers-market');
              setActiveRoute({ type: 'suppliers_market' });
            }}
            onOpenAbout={() => openFunnelPathCleanly('/about')}
            onOpenFunnelPath={openFunnelPathCleanly}
            onGoHome={() => {
              navigateCleanPath('/');
              setActiveRoute({ type: 'app' });
              setActiveView('home');
            }}
          />
        </Suspense>
      );
    }
  }

  // Render Dedicated Client Portal Sub-URL (/c/:slug, /client/:slug, /login/client)
  if (activeRoute.type === 'client_portal') {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <ClientPublicPortalView
          slug={activeRoute.slug}
          onOpenStore={(slug) => {
            navigateCleanPath(`/store/${encodeURIComponent(slug)}`);
            setActiveRoute({ type: 'store', slug });
          }}
          onOpenMarket={() => {
            navigateCleanPath('/market');
            setActiveRoute({ type: 'market' });
          }}
          onOpenLogin={(role) => {
            const targetRole = role === 'supplier' ? 'supplier' : 'artisan';
            setAuthRegisterRole(targetRole);
            setAuthGatewayMode('login');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath(targetRole === 'supplier' ? '/login/supplier' : '/login');
            setActiveRoute({ type: 'app' });
          }}
          onGoHome={() => {
            navigateCleanPath('/');
            setActiveRoute({ type: 'app' });
            setActiveView('home');
          }}
        />
      </Suspense>
    );
  }

  // Render Standalone Shareable Product Landing Page (/product/:id or /p/:id)
  if (activeRoute.type === 'product' && activeRoute.productId) {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <PublicProductLandingView
          productId={activeRoute.productId}
          onOpenStore={(slug) => {
            navigateCleanPath(`/store/${encodeURIComponent(slug)}`);
            setActiveRoute({ type: 'store', slug });
          }}
          onOpenMarketplace={() => {
            navigateCleanPath('/market');
            setActiveRoute({ type: 'market' });
          }}
          onGoHome={() => {
            navigateCleanPath('/');
            setActiveRoute({ type: 'app' });
            setActiveView('home');
          }}
        />
      </Suspense>
    );
  }

  // Render Suppliers Market if requested via direct link or hash
  if (activeRoute.type === 'suppliers_market') {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <SuppliersMarketView
          profile={profile}
          onNavigateBack={() => {
            navigateCleanPath('/');
            setActiveRoute({ type: 'app' });
          }}
          onNavigateToMyOrders={() => {
            navigateCleanPath('/suppliers');
            setActiveRoute({ type: 'app' });
            setActiveView('suppliers');
          }}
          onOpenSupplierStore={(slug) => {
            navigateCleanPath(`/supplier/${encodeURIComponent(slug)}`);
            setActiveRoute({ type: 'supplier_store', slug });
          }}
          onNavigateToCentralMarket={() => {
            navigateCleanPath('/market');
            setActiveRoute({ type: 'market' });
          }}
        />
      </Suspense>
    );
  }

  // Render Public Supplier Storefront if requested via /supplier/:slug or /sup/:slug
  if (activeRoute.type === 'supplier_store' && activeRoute.slug) {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <SupplierPublicStoreView
          slug={activeRoute.slug}
          profile={profile}
          onNavigateToSuppliersMarket={() => {
            navigateCleanPath('/suppliers-market');
            setActiveRoute({ type: 'suppliers_market' });
          }}
          onNavigateToCentralMarket={() => {
            navigateCleanPath('/market');
            setActiveRoute({ type: 'market' });
          }}
          onNavigateToApp={
            profile
              ? () => {
                  navigateCleanPath('/');
                  setActiveRoute({ type: 'app' });
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  // Render Central Marketplace if requested via direct link or hash
  if (activeRoute.type === 'market') {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <MarketplaceView
          profile={profile}
          onNavigateHome={() => {
            navigateCleanPath('/');
            setActiveRoute({ type: 'app' });
          }}
          onOpenStoreModal={() => {
            setArtisanStoreInitialTab('products');
            setActiveView('my_store');
            navigateCleanPath('/my-store');
            setActiveRoute({ type: 'app' });
          }}
          onNavigateToSuppliersMarket={
            featureFlags.suppliersMarketplaceEnabled
              ? () => {
                  navigateCleanPath('/suppliers-market');
                  setActiveRoute({ type: 'suppliers_market' });
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  // Render Public Member Personal Profile if requested via /u/:slug, /profile/:slug, /member/:slug
  if (activeRoute.type === 'member_profile' && activeRoute.slug) {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <div className="min-h-screen bg-[#F2ECE1] dark:bg-[#060B18] text-[#0C1427] dark:text-[#F7F3EA]" dir="rtl">
          <MemberPersonalProfileView
            targetMemberId={activeRoute.slug}
            currentUserProfile={profile}
            mode="modal"
            onGoBack={() => {
              navigateCleanPath('/market');
              setActiveRoute({ type: 'market' });
            }}
            onGoHome={() => {
              navigateCleanPath('/');
              setActiveRoute({ type: 'app' });
            }}
            onOpenStore={(slug, role) => {
              if (role === 'supplier') {
                navigateCleanPath(`/supplier/${encodeURIComponent(slug)}`);
                setActiveRoute({ type: 'supplier_store', slug });
              } else {
                navigateCleanPath(`/store/${encodeURIComponent(slug)}`);
                setActiveRoute({ type: 'store', slug });
              }
            }}
          />
        </div>
      </Suspense>
    );
  }

  // Render Public Artisan Store & Catalog if requested via /store/:slug, /catalog/:slug, /w/:slug, /artist/:slug
  if (activeRoute.type === 'store' && activeRoute.slug) {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <PublicStorefrontView
          slug={activeRoute.slug}
          onNavigateToApp={() => {
            navigateCleanPath('/');
            setActiveRoute({ type: 'app' });
          }}
          onNavigateToMarket={() => {
            navigateCleanPath('/market');
            setActiveRoute({ type: 'market' });
          }}
        />
      </Suspense>
    );
  }

  // Kiosk Locked Device Mode takes top priority when a branch terminal is pinned to this browser
  if (lockedTerminal) {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <LockedTerminalShell
          config={lockedTerminal}
          onUnlocked={() => {
            setLockedTerminal(null);
            setActiveView('home');
          }}
        />
      </Suspense>
    );
  }

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F2ECE1] dark:bg-[#060B18] text-[#0C1427] dark:text-[#F7F3EA] font-sans" dir="rtl">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[#EA580C] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-bold text-[#334155] dark:text-[#CBD5E1]">جاري تشغيل منظومة الشمساوية...</p>
        </div>
      </div>
    );
  }

  // Password recovery flow always takes top priority over cached profiles/landing
  if (isPasswordRecovery) {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <ResetPasswordScreen
          onSuccess={async () => {
            if (typeof window !== 'undefined') {
              window.history.replaceState({}, '', '/');
            }
            setIsPasswordRecovery(false);
            const supProfile = await getCurrentSupplierFromSupabase();
            if (supProfile) {
              setProfile(supProfile);
              localStorage.setItem('alshams_profile', JSON.stringify(supProfile));
              return;
            }
            const { workshop } = await getCurrentWorkshopFromSupabase();
            if (workshop) {
              setProfile(workshop);
              localStorage.setItem('alshams_profile', JSON.stringify(workshop));
            } else {
              setShowAuthGateway(true);
              setAuthGatewayMode('login');
            }
          }}
          onRequestNewLink={async () => {
            if (typeof window !== 'undefined') {
              window.history.replaceState({}, '', '/');
            }
            await supabase.auth.signOut().catch(() => {});
            setIsPasswordRecovery(false);
            setProfile(null);
            setAuthGatewayMode('login');
            setShowAuthGateway(true);
          }}
        />
      </Suspense>
    );
  }

  // First-time Google OAuth user needs to complete their workshop or supplier profile once
  if (!profile && pendingGoogleSessionUser) {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <CompleteWorkshopScreen
          userEmail={pendingGoogleSessionUser.email}
          initialArtistName={pendingGoogleSessionUser.fullName}
          initialAccountRole={oauthIntendedRole}
          onWorkshopCreated={(newProfile) => {
            setPendingGoogleSessionUser(null);
            setShowAuthGateway(false);
            setProfile(newProfile);
            localStorage.setItem('alshams_profile', JSON.stringify(newProfile));
          }}
          onLogout={async () => {
            await supabase.auth.signOut().catch(() => {});
            localStorage.removeItem('alshams_profile');
            localStorage.removeItem('alshams_supplier_profile');
            setPendingGoogleSessionUser(null);
            setProfile(null);
            setShowAuthGateway(true);
          }}
        />
      </Suspense>
    );
  }

  // If unauthenticated and no valid profile, show Landing Page by default or Auth Gateway if user requested login/register
  if (!profile) {
    if (showAuthGateway || suspensionNotice) {
      return (
        <Suspense fallback={<AppScreenFallback />}>
          <AuthGateway
            initialMode={authGatewayMode}
            initialRegisterRole={authRegisterRole}
            portalAccountSlug={portalAuthSlug}
            onBackToLanding={() => {
              setSuspensionNotice(null);
              setPortalAuthSlug(undefined);
              setShowAuthGateway(false);
              navigateCleanPath('/');
            }}
            onOpenClientPortal={() => {
              setShowAuthGateway(false);
              setPortalAuthSlug(undefined);
              navigateCleanPath('/login/client');
              setActiveRoute({ type: 'client_portal' });
            }}
            recoveryError={suspensionNotice}
            onClearRecoveryError={() => setSuspensionNotice(null)}
            onAuthenticated={(p) => {
              setSuspensionNotice(null);
              setPendingGoogleSessionUser(null);
              setPortalAuthSlug(undefined);
              setShowAuthGateway(false);
              setProfile(p);
              localStorage.setItem('alshams_profile', JSON.stringify(p));
              navigateCleanPath('/', true);
            }}
          />
        </Suspense>
      );
    }

    return (
      <Suspense fallback={<AppScreenFallback />}>
        <LandingPage
          onOpenLogin={() => {
            setAuthRegisterRole('artisan');
            setAuthGatewayMode('login');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath('/login');
          }}
          onOpenRegister={() => {
            setAuthRegisterRole('artisan');
            setAuthGatewayMode('signup');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath('/signup');
          }}
          onOpenRegisterSupplier={() => {
            setAuthRegisterRole('supplier');
            setAuthGatewayMode('signup');
            setPortalAuthSlug(undefined);
            setShowAuthGateway(true);
            navigateCleanPath('/signup/supplier');
          }}
          onOpenMarketplace={() => {
            navigateCleanPath('/market');
            setActiveRoute({ type: 'market' });
          }}
          onOpenSuppliersMarket={() => {
            navigateCleanPath('/suppliers-market');
            setActiveRoute({ type: 'suppliers_market' });
          }}
          onOpenAbout={() => openFunnelPathCleanly('/about')}
          onOpenStore={(slug) => {
            navigateCleanPath(`/store/${encodeURIComponent(slug)}`);
            setActiveRoute({ type: 'store', slug });
          }}
          onOpenSupplierStore={(slug) => {
            navigateCleanPath(`/supplier/${encodeURIComponent(slug)}`);
            setActiveRoute({ type: 'supplier_store', slug });
          }}
          isDarkMode={isDarkMode}
          onToggleTheme={handleToggleTheme}
        />
      </Suspense>
    );
  }

  // Gatekeeper: If workshop is suspended or banned and user is NOT a Super Admin, block access
  const isSuspendedOrBanned =
    profile &&
    !isUserAdmin(profile) &&
    (profile.status === 'suspended' || profile.status === 'banned' || profile.isFrozen);

  if (isSuspendedOrBanned) {
    return (
      <Suspense fallback={<AppScreenFallback />}>
        <AccessGate
          workshop={profile}
          onRefreshStatus={checkWorkshopStatus}
          onLogout={handleLogout}
        />
      </Suspense>
    );
  }

  // Track if any modal, drawer, or dialog is currently open across the entire application
  const isAnyModalOpen = Boolean(
    isSidebarOpen ||
    isSearchOpen ||
    isNotificationsOpen ||
    isProfileSettingsOpen ||
    isCraftsSelectorOpen ||
    isUserGuideOpen ||
    isCloudMigrationOpen ||
    isSyncCenterOpen ||
    isSupportOpen ||
    isTourOpen ||
    isExchangeRatesOpen ||
    isInventoryLedgerOpen ||
    isMaterialsModalOpen ||
    isProductsModalOpen ||
    isAdminExpensesOpen ||
    isNewMaterialOpen ||
    isNewClientOpen ||
    isNewSupplierOpen ||
    isNewEmployeeOpen ||
    isQuoteDrawerOpen ||
    isMessagesHubOpen ||
    isArtisanStoreModalOpen ||
    isSupplierStoreModalOpen
  );

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-[#F2ECE1] dark:bg-[#060B18] text-[#0C1427] dark:text-[#F7F3EA] font-sans transition-colors duration-200" dir="rtl">
      {/* Top Navbar */}
      <Navbar
        profile={profile}
        hasActiveSession={true}
        isSuperAdminMode={isSuperAdminMode}
        adminBellCounts={adminBellCounts}
        onSelectAdminNotificationSection={(sec) => {
          setAdminInitialTab(sec);
          setAdminNavNonce((n) => n + 1);
          navigateTo('home');
        }}
        unreadNotificationsCount={
          notifications.filter((n) => !n.isRead).length + (isUserAdmin(profile) ? adminAlerts.length : 0)
        }
        unreadMessagesCount={unreadMessagesCount}
        onOpenMessagesHub={() => {
          setNotificationsInitialTab('messages');
          setIsMessagesHubOpen(true);
        }}
        onToggleSidebar={() => setIsSidebarOpen(true)}
        onOpenSyncCenter={() => setIsSyncCenterOpen(true)}
        onOpenSettingsHub={() => setIsProfileSettingsOpen(true)}
        onOpenGlobalSearch={() => {
          loadSearchCacheAndNotifications();
          setIsSearchOpen(true);
        }}
        onGoHome={goHome}
        onOpenNotifications={() => {
          loadSearchCacheAndNotifications();
          if (isUserAdmin(profile)) {
            loadAdminAlerts();
            loadAdminInboxUnreadCount();
            const unreadTotalNotif = notifications.filter((n) => !n.isRead).length + adminAlerts.length;
            setNotificationsInitialTab(unreadTotalNotif === 0 && adminInboxUnreadCount > 0 ? 'messages' : 'admin');
          } else {
            setNotificationsInitialTab('notifications');
          }
          setIsNotificationsOpen(true);
        }}
        onOpenNewMaterialModal={() => setIsNewMaterialOpen(true)}
        onNavigateToCalculator={() => navigateTo('calculator')}
        onOpenSupplierInvoice={() => setIsNewSupplierOpen(true)}
        onNavigateToSales={() => navigateTo('sales')}
        onOpenNewClientModal={() => setIsNewClientOpen(true)}
        onOpenNewEmployeeModal={() => setIsNewEmployeeOpen(true)}
        onNavigateToCatalog={handleNavigateToCatalog}
        onNavigateToMarketplace={() => navigateTo('marketplace')}
        onOpenArtisanStore={() => handleOpenArtisanStore('products')}
        onOpenLiveStoreStudio={() => navigateTo('my_store_studio')}
        onNavigateToFamily={() => {
          navigateTo('family');
        }}
        onNavigateToExecutiveBrief={() =>
          navigateTo(profile?.accountRole === 'supplier' ? 'supplier_executive_brief' : 'executive_brief')
        }
        onOpenPersonalProfile={() => navigateTo('personal_profile')}
        activeView={activeView}
        isDarkMode={isDarkMode}
        onToggleTheme={handleToggleTheme}
        themeMode={themeMode}
        onSelectThemeMode={setThemeMode}
      />

      {/* Super Admin Executive Context Mode Banner */}
      {switchedWorkshopContext && (
        <aside aria-label="شريط وضع الإشراف" className="bg-gradient-to-r from-[#060B18] via-[#132040] to-[#9A3412] text-[#F7F3EA] px-4 py-2 text-xs font-black flex flex-wrap items-center justify-between gap-2 border-b border-[#EA580C]/45 shadow-md">
          <div className="flex items-center gap-2">
            <span className="text-sm">👑</span>
            <span>
              أنت الآن في وضع الإشراف على{' '}
              {(switchedWorkshopContext as any)?.accountRole === 'supplier' ? 'متجر المورد' : 'ورشة'}:{' '}
              <strong className="text-[#FDBA74]">"{switchedWorkshopContext.brandName}"</strong> (
              {(switchedWorkshopContext as any)?.accountRole === 'supplier' ? 'المورد' : 'الفنان'}:{' '}
              {switchedWorkshopContext.artistName})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigateTo('admin')}
              className="px-3 py-1 rounded-xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] hover:from-[#9A3412] hover:to-[#EA580C] text-white text-[11px] font-black cursor-pointer transition shadow-xs"
            >
              العودة للوحة الإشراف
            </button>
            <button
              type="button"
              onClick={() => {
                if (originalSuperAdminProfile) {
                  setProfile(originalSuperAdminProfile);
                  localStorage.setItem('alshams_profile', JSON.stringify(originalSuperAdminProfile));
                }
                setSwitchedWorkshopContext(null);
              }}
              className="px-3 py-1 rounded-xl bg-[#0D162E] hover:bg-[#1A2B54] text-[#F7F3EA] border border-[#2D4475] text-[11px] font-bold cursor-pointer transition"
            >
              إنهاء وضع الإشراف
            </button>
          </div>
        </aside>
      )}

      {/* Welcome Banner: يظهر فقط للورش وليس للسوبر أدمن */}
      {showWelcomeBanner && profile && !isSuperAdminMode && (
        <aside aria-label="رسالة الترحيب" className="bg-gradient-to-l from-[#F7F3EA] via-[#EFE9DC] to-[#FFEDD5] dark:from-[#0D162E] dark:via-[#132040] dark:to-[#1E130A] border-b border-[#D4CCBC] dark:border-[#EA580C]/35 px-4 py-2.5 text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA] flex items-center justify-between animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-2">
            <img
              src="/alshams_falcon_emblem.png"
              alt=""
              className="w-5 h-5 object-contain shrink-0"
            />
            <span>
              أهلاً بك يا{' '}
              <strong className="text-[#C2410C] dark:text-amber-300">
                {profile.artistName ||
                  (profile.accountRole === 'supplier' ? 'مورد الشمساوية' : 'فنان الشمساوية')}
              </strong>{' '}
              في {profile.accountRole === 'supplier' ? 'متجر المورد' : 'ورشتك'}{' '}
              <strong>{profile.brandName || 'الشمساوية هاند ميد'}</strong> — نتمنى لك يوماً موفقاً!
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowWelcomeBanner(false)}
            className="p-1.5 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] text-[#334155] dark:text-[#CBD5E1] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] transition cursor-pointer"
            title="إغلاق الترحيب"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </aside>
      )}

      {/* Global Sub-Page Bar: زر الرجوع للصفحة السابقة بجوار الخروج للصفحة الرئيسية */}
      {activeView !== 'home' && activeView !== 'my_store_studio' && (
        <aside aria-label="شريط التنقل السريع" className="sticky top-0 z-30 w-full max-w-full bg-[#F7F3EA]/95 dark:bg-[#0D162E]/95 backdrop-blur-md border-b border-[#D4CCBC] dark:border-[#22355E] px-2.5 sm:px-6 py-2 sm:py-2.5 shadow-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* زر الرجوع للصفحة السابقة */}
            <button
              type="button"
              onClick={navigateBack}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-gradient-to-b from-[#FFEDD5] to-[#FED7AA] dark:from-[#1A294B] dark:to-[#0D162E] text-[#9A3412] dark:text-[#FDBA74] border border-[#EA580C]/45 dark:border-[#EA580C]/50 hover:border-[#EA580C] text-[11px] sm:text-xs font-black transition cursor-pointer shrink-0"
              title="الرجوع للصفحة السابقة"
            >
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#EA580C] dark:text-amber-400" />
              <span>رجوع</span>
            </button>

            {/* زر الخروج للصفحة الرئيسية */}
            <button
              type="button"
              onClick={goHome}
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-xs font-bold transition cursor-pointer shrink-0"
              title="الخروج للصفحة الرئيسية"
            >
              <Home className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#C2410C] dark:text-amber-300" />
              <span className="hidden sm:inline">الرئيسية</span>
            </button>
          </div>

          {/* Current Page Title (with Super Admin UI Studio per-page override) + Close button */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="min-w-0 flex flex-col items-end">
              <span className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] whitespace-nowrap px-2.5 sm:px-3 py-1 rounded-xl bg-[#E9E2D4]/90 dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E]">
                {uiLayoutConfig.pageOverrides?.[activeView]?.title || VIEW_TITLES[activeView]}
              </span>
              {!uiLayoutConfig.pageOverrides?.[activeView]?.hideSubtitle &&
                uiLayoutConfig.pageOverrides?.[activeView]?.subtitle && (
                  <span className="hidden md:block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] truncate max-w-[360px] mt-0.5 px-1">
                    {uiLayoutConfig.pageOverrides[activeView].subtitle}
                  </span>
                )}
            </div>
            <button
              type="button"
              onClick={goHome}
              aria-label="إغلاق والعودة للرئيسية"
              title="إغلاق والعودة للرئيسية"
              className="w-8 h-8 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] hover:border-rose-500 hover:text-rose-600 text-[#0C1427] dark:text-[#F7F3EA] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </aside>
      )}

      {/* Main Content View Switcher (zero-stall direct render, no AnimatePresence blocking Suspense) */}
      <main className="flex-1 pb-16 w-full max-w-full overflow-x-clip">
        <div key={activeView} className="w-full">
          <Suspense fallback={<ViewFallback />}>
            {activeView === 'home' && (
          isUserAdmin(profile) && !switchedWorkshopContext ? (
            <AdminDashboard
              profile={profile}
              initialTab={adminInitialTab}
              navigationKey={adminNavNonce}
              onNavigateHome={goHome}
              onOpenMessagesHub={() => {
                setNotificationsInitialTab('messages');
                setIsMessagesHubOpen(true);
              }}
              onOpenNotificationsCenter={() => {
                loadAdminAlerts();
                loadSearchCacheAndNotifications();
                setNotificationsInitialTab('admin');
                setIsNotificationsOpen(true);
              }}
              onOpenUnifiedAI={() => navigateTo('ai_agent')}
              onLogout={handleLogout}
              onProfileUpdated={(updated) => {
                setProfile(updated);
                localStorage.setItem('alshams_profile', JSON.stringify(updated));
              }}
              onSelectActiveWorkshop={(workshop) => {
                if (!originalSuperAdminProfile && profile) {
                  setOriginalSuperAdminProfile(profile);
                }
                setSwitchedWorkshopContext(workshop);
                const targetWid = workshop.id || workshop.workshopId || (workshop as any).tenantId || '';
                const adminEmail = profile?.email || originalSuperAdminProfile?.email || workshop.email;
                const merged: UserProfile = {
                  ...workshop,
                  id: targetWid,
                  workshopId: targetWid,
                  tenantId: targetWid,
                  role: 'superadmin',
                  email: adminEmail,
                };
                setProfile(merged);
                localStorage.setItem('alshams_profile', JSON.stringify(merged));
                setActiveView('home');
                if (targetWid) {
                  hydrateWorkshopIntoDexie(targetWid, { asSuperAdmin: true, userEmail: adminEmail }).catch(() => {});
                }
              }}
            />
          ) : profile.accountRole === 'supplier' ? (
            !featureFlags.supplierPortalEnabled ? (
              <div className="max-w-lg mx-auto my-12 p-6 rounded-3xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-center space-y-4">
                <h2 className="text-base font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  بوابة موردي الخامات متوقفة مؤقتاً للصيانة والتطوير
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  قامت إدارة المنظومة بإيقاف ظهور بوابة الموردين مؤقتاً أثناء إجراء تحديثات. كافة بياناتك وخاماتك محفوظة بأمان.
                </p>
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-black cursor-pointer"
                  >
                    تحديث الحالة
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-4 py-2 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold cursor-pointer"
                  >
                    تسجيل الخروج
                  </button>
                </div>
              </div>
            ) : (
              <SupplierHomeScreen
                profile={profile}
                onNavigateToCatalog={() => navigateTo('supplier_catalog')}
                onOpenStorefrontModal={() => setIsSupplierStoreModalOpen(true)}
                onNavigateToOrders={() => navigateTo('supplier_orders')}
                onNavigateToCustomers={() => navigateTo('supplier_customers')}
                onNavigateToFinance={() => navigateTo('supplier_finance')}
                onNavigateToErpHub={() => navigateTo('supplier_erp_hub')}
                onNavigateToPos={() => navigateTo('supplier_pos')}
                onNavigateToWarehouseErp={() => navigateTo('supplier_warehouse_erp')}
                onNavigateToHrTerminal={() => navigateTo('supplier_hr_terminal')}
                onNavigateToExecutiveBrief={() => navigateTo('supplier_executive_brief')}
                onNavigateToFamily={() => navigateTo('family')}
                onNavigateToPersonalProfile={() => navigateTo('personal_profile')}
                onNavigateToSuppliersMarket={() => navigateTo('suppliers_market')}
                onNavigateToUnifiedMaterials={handleNavigateToUnifiedMaterials}
                onPreviewPublicStore={(slug) => {
                  navigateCleanPath(`/supplier/${encodeURIComponent(slug)}`);
                  setActiveRoute({ type: 'supplier_store', slug });
                }}
              />
            )
          ) : (
            <WorkshopHomeScreen
              profile={profile}
              onNavigateToCalculator={() => navigateTo('calculator')}
              onNavigateToArchive={() => navigateTo('archive')}
              onNavigateToCatalog={handleNavigateToCatalog}
              onOpenArtisanStore={handleOpenArtisanStore}
              onOpenPersonalProfile={() => navigateTo('personal_profile')}
              onNavigateToAIAgent={() => navigateTo('ai_agent')}
              onNavigateToMaterials={() => navigateTo('materials')}
              onNavigateToUnifiedMaterials={handleNavigateToUnifiedMaterials}
              onNavigateToSuppliers={() => navigateTo('suppliers')}
              onNavigateToSuppliersMarket={() => navigateTo('suppliers_market')}
              onNavigateToSales={() => navigateTo('sales')}
              onNavigateToCustomers={() => navigateTo('customers')}
              onNavigateToInvoices={() => navigateTo('invoices')}
              onNavigateToWorkOrders={handleNavigateToWorkOrders}
              onNavigateToTreasuries={() => navigateTo('treasuries')}
              onNavigateToPurchases={() => navigateTo('purchases')}
              onNavigateToAccounts={() => navigateTo('accounts')}
              onNavigateToHR={() => navigateTo('hr')}
              onNavigateToReports={() => navigateTo('reports')}
              onNavigateToExecutiveBrief={() => navigateTo('executive_brief')}
              onNavigateToFixedAssets={() => navigateTo('fixed_assets')}
              onOpenExchangeRatesModal={() => setIsExchangeRatesOpen(true)}
              onOpenInventoryModal={(tab?: string) => {
                if (tab === 'products') {
                  navigateTo('finished_products');
                } else if (tab === 'audit') {
                  navigateTo('inventory_audit');
                } else {
                  navigateTo('inventory_materials');
                }
              }}
              onOpenAdminCostsModal={() => setIsAdminExpensesOpen(true)}
              onOpenNewMaterialModal={() => setIsNewMaterialOpen(true)}
              onOpenNewClientModal={() => setIsNewClientOpen(true)}
              onOpenNewSupplierModal={() => setIsNewSupplierOpen(true)}
              onOpenCreateSupplier={() => setIsNewSupplierOpen(true)}
              onOpenSupplierInvoice={() => setIsNewSupplierOpen(true)}
              onOpenNewEmployeeModal={() => setIsNewEmployeeOpen(true)}
              isAnyModalOpen={isAnyModalOpen}
              themeMode={themeMode}
              onSelectThemeMode={setThemeMode}
            />
          )
        )}

        {activeView === 'calculator' && (
          <ProductionCalculator
            key={calculatorInitialRecord?.id ? `calc_${calculatorInitialRecord.id}` : 'calc_fresh'}
            profile={profile}
            initialRecord={calculatorInitialRecord}
            onOpenWhatsAppShare={handleOpenWhatsAppShare}
            onOpenNewMaterialModal={() => setIsNewMaterialOpen(true)}
            onOpenManageCrafts={() => setIsCraftsSelectorOpen(true)}
            onAddCraftToProfile={(craftId: string) => {
              const cur = Array.isArray(profile.selectedCrafts) ? profile.selectedCrafts : ['macrame'];
              if (cur.includes(craftId)) return;
              const nextCrafts = [...cur, craftId];
              const updated = { ...profile, selectedCrafts: nextCrafts };
              setProfile(updated);
              try {
                localStorage.setItem('alshams_profile', JSON.stringify(updated));
              } catch {}
              tenantStorage.saveProfile(updated).catch(() => {});
              const workshopId = getCachedCurrentWorkshopId(profile);
              if (workshopId) {
                updateWorkshopProfileInSupabase(workshopId, {
                  selectedCrafts: nextCrafts,
                }).catch(() => {});
              }
            }}
            onSavedSuccess={() => {
              getCurrentWorkshopId(profile)
                .then((wid) => flushProductSync(wid))
                .catch(() => {});
            }}
            externalNotesToTransfer={calculatorExternalNotes}
            onNotesTransferredHandled={() => setCalculatorExternalNotes(null)}
          />
        )}

        {activeView === 'archive' && (
          <ProductArchive
            profile={profile}
            onSelectRecordToLoad={handleSelectRecordToLoad}
            onOpenWhatsAppShare={handleOpenWhatsAppShare}
            onNavigateToCatalog={() => navigateTo('catalog')}
            onNavigateToWorkOrders={() => navigateTo('work_orders')}
          />
        )}

        {activeView === 'catalog' && (
          <WorkshopCatalog
            profile={profile}
            initialTab="catalog"
            initialOpenDirectAdd={openDirectProductOnCatalogEnter}
            onConsumeInitialDirectAdd={() => setOpenDirectProductOnCatalogEnter(false)}
            onSelectRecordToLoad={handleSelectRecordToLoad}
            onOpenWhatsAppShare={handleOpenWhatsAppShare}
            onOpenMyStore={() => handleOpenArtisanStore('products')}
            onOpenMarketplace={() => {
              navigateCleanPath('/market');
              setActiveRoute({ type: 'market' });
            }}
          />
        )}

        {activeView === 'my_store' && (
          <ArtisanStorefrontModal
            isOpen={true}
            displayMode="page_store"
            onClose={navigateBack}
            profile={profile}
            initialTab={artisanStoreInitialTab === 'orders' ? 'studio' : artisanStoreInitialTab}
            onOpenOrdersPage={() => navigateTo('my_orders')}
            onOpenCalculatorForRecord={(rec: any) => {
              setCalculatorInitialRecord(rec);
              navigateTo('calculator');
            }}
            onOpenPersonalProfile={() => navigateTo('personal_profile')}
          />
        )}

        {activeView === 'my_store_studio' && (
          <LiveStorefrontStudioPage
            profile={profile}
            onClose={goHome}
            onOpenStoreSettings={() => handleOpenArtisanStore('products')}
            onOpenAddProduct={() =>
              navigateTo(
                (profile as any)?.accountRole === 'supplier' ? 'supplier_catalog' : 'catalog'
              )
            }
            onNavigateToMarket={() => navigateTo('marketplace')}
            onNavigateToSuppliersMarket={() => navigateTo('suppliers_market')}
          />
        )}

        {activeView === 'my_orders' && (
          <ArtisanStorefrontModal
            isOpen={true}
            displayMode="page_orders"
            onClose={navigateBack}
            profile={profile}
            initialOrderId={selectedStoreOrderId}
            initialTab="orders"
            onOpenCalculatorForRecord={(rec: any) => {
              setCalculatorInitialRecord(rec);
              navigateTo('calculator');
            }}
            onOpenPersonalProfile={() => navigateTo('personal_profile')}
          />
        )}

        {activeView === 'materials' && (
          <MaterialsView
            workshop={profile}
            initialOpenAddModal={false}
            initialOpenUnifiedPicker={openUnifiedPickerOnEnter}
            onResetOpenUnifiedPicker={() => setOpenUnifiedPickerOnEnter(false)}
            onOpenHelp={(sec: string) => {
              setUserGuideSection(sec);
              setIsUserGuideOpen(true);
            }}
            onNavigateToPurchases={handleOpenPurchaseForMaterial}
          />
        )}

        {activeView === 'suppliers' && (
          <SuppliersView
            workshop={profile}
            initialOpenAddModal={false}
            onOpenHelp={(sec: string) => {
              setUserGuideSection(sec);
              setIsUserGuideOpen(true);
            }}
            onOpenCreateSupplier={() => setIsNewSupplierOpen(true)}
            onOpenSuppliersMarket={
              isUserAdmin(profile) || featureFlags.suppliersMarketplaceEnabled
                ? () => navigateTo('suppliers_market')
                : undefined
            }
          />
        )}

        {activeView === 'suppliers_market' && (
          <SuppliersMarketView
            profile={profile}
            onNavigateBack={navigateBack}
            onNavigateToMyOrders={() => navigateTo('suppliers')}
            onOpenSupplierStore={(slug) => {
              navigateCleanPath(`/supplier/${encodeURIComponent(slug)}`);
              setActiveRoute({ type: 'supplier_store', slug });
            }}
            onNavigateToCentralMarket={() => navigateTo('marketplace')}
          />
        )}

        {activeView === 'customers' && (
          <CustomersView
            workshop={profile}
            initialOpenAddModal={false}
            onOpenHelp={(sec: string) => {
              setUserGuideSection(sec);
              setIsUserGuideOpen(true);
            }}
          />
        )}

        {activeView === 'sales' && (
          <SalesOrdersView
            profile={profile}
            onOpenWhatsAppQuote={handleOpenWhatsAppShare}
            onOpenNewClientModal={() => setIsNewClientOpen(true)}
          />
        )}

        {activeView === 'invoices' && (
          <InvoicesView
            workshop={profile}
            onOpenHelp={(sec: string) => {
              setUserGuideSection(sec);
              setIsUserGuideOpen(true);
            }}
            onOpenDocumentPreview={() => {}}
          />
        )}

        {activeView === 'purchases' && (
          <PurchasesView
            workshop={profile}
            initialMaterial={purchaseInitialMaterial}
            onClearInitialMaterial={() => setPurchaseInitialMaterial(null)}
            onOpenHelp={(sec: string) => {
              setUserGuideSection(sec);
              setIsUserGuideOpen(true);
            }}
            onOpenNewMaterial={() => setIsNewMaterialOpen(true)}
            onOpenCreateSupplier={() => setIsNewSupplierOpen(true)}
          />
        )}

        {activeView === 'work_orders' && (
          <WorkOrdersView
            workshop={profile}
            initialStage={workOrdersInitialStage}
            onOpenHelp={(sec: string) => {
              setUserGuideSection(sec);
              setIsUserGuideOpen(true);
            }}
          />
        )}

        {activeView === 'treasuries' && (
          <TreasuriesView
            workshop={profile}
            onOpenHelp={(sec: string) => {
              setUserGuideSection(sec);
              setIsUserGuideOpen(true);
            }}
          />
        )}

        {activeView === 'accounts' && (
          <AccountsView
            workshop={profile}
            onOpenHelp={(sec: string) => {
              setUserGuideSection(sec);
              setIsUserGuideOpen(true);
            }}
            onNavigateToSales={() => navigateTo('sales')}
            onNavigateToPurchases={() => navigateTo('purchases')}
          />
        )}

        {activeView === 'fixed_assets' && (
          <FixedAssetsView
            profile={profile}
            onGoBack={navigateBack}
            onOpenHelp={(sec: any) => {
              setUserGuideSection(String(sec || ''));
              setIsUserGuideOpen(true);
            }}
          />
        )}

        {activeView === 'hr' && (
          <HRWorkforceModule
            profile={profile}
            onOpenNewEmployeeModal={() => setIsNewEmployeeOpen(true)}
          />
        )}

        {activeView === 'reports' && (
          <SaaSReportsAnalyticsView
            profile={profile}
          />
        )}

        {activeView === 'ai_agent' && (
          isUserAdmin(profile) ? (
            <UnifiedAICommandCenter
              profile={profile}
              currentCategory={currentCategory}
              onApplyCategoryFromAI={handleApplyCategoryFromAI}
              onApplyEstimatedLaborWage={handleApplyEstimatedLaborWage}
              onTransferNotesToCalculator={handleTransferNotesToCalculator}
              onExportStructuredToCalculator={handleExportStructuredToCalculator}
              onNavigateHome={goHome}
            />
          ) : isSakrUnlockedBySubscription(
              userSubscription,
              (profile as any)?.accountRole === 'supplier' ? 'supplier' : 'artisan',
              false
            ) ? (
            <FalconAIAgent
              profile={profile}
              currentCategory={currentCategory}
              onApplyCategoryFromAI={handleApplyCategoryFromAI}
              onApplyEstimatedLaborWage={handleApplyEstimatedLaborWage}
              onTransferNotesToCalculator={handleTransferNotesToCalculator}
              onExportStructuredToCalculator={handleExportStructuredToCalculator}
              isFullscreen={true}
              onClose={goHome}
            />
          ) : (
            <div className="max-w-xl mx-auto my-8 p-6 rounded-2xl bg-[#FFFDF8] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-center space-y-4" dir="rtl">
              <div className="text-3xl">🦅</div>
              <h2 className="text-lg font-black text-[#0C1427] dark:text-[#F7F3EA]">
                المستشار الهندسي «صقر الشمساوية» غير مفعّل في باقاتك الحالية
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                يمكنك تفعيل باقة المساعدين الذكيين (أو أي باقة تشمل صقر) من صفحة «اشتراكاتي» بضغطة واحدة — مجاناً حالياً لفترة محدودة.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateTo('my_subscriptions')}
                  className="px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-black cursor-pointer"
                >
                  فتح صفحة اشتراكاتي 👑
                </button>
                <button
                  type="button"
                  onClick={goHome}
                  className="px-4 py-2.5 rounded-xl border border-[#D4CCBC] dark:border-[#22355E] text-xs sm:text-sm font-bold text-[#0C1427] dark:text-[#F7F3EA] cursor-pointer"
                >
                  الرئيسية
                </button>
              </div>
            </div>
          )
        )}

        {(activeView === 'admin' || activeView === 'appeals' || activeView === 'messaging') && (
          <AdminDashboard
            profile={profile}
            initialTab={
              activeView === 'appeals'
                ? 'appeals'
                : activeView === 'messaging'
                ? 'messaging'
                : adminInitialTab
            }
            navigationKey={adminNavNonce}
            onNavigateHome={goHome}
            onOpenMessagesHub={() => {
              setNotificationsInitialTab('messages');
              setIsMessagesHubOpen(true);
            }}
            onOpenNotificationsCenter={() => {
              loadAdminAlerts();
              loadSearchCacheAndNotifications();
              setNotificationsInitialTab('admin');
              setIsNotificationsOpen(true);
            }}
            onOpenUnifiedAI={() => navigateTo('ai_agent')}
            onLogout={handleLogout}
            onProfileUpdated={(updated) => {
              setProfile(updated);
              localStorage.setItem('alshams_profile', JSON.stringify(updated));
            }}
            onSelectActiveWorkshop={(workshop) => {
              if (!originalSuperAdminProfile && profile) {
                setOriginalSuperAdminProfile(profile);
              }
              setSwitchedWorkshopContext(workshop);
              const targetWid = workshop.id || workshop.workshopId || (workshop as any).tenantId || '';
              const adminEmail = profile?.email || originalSuperAdminProfile?.email || workshop.email;
              const merged: UserProfile = {
                ...workshop,
                id: targetWid,
                workshopId: targetWid,
                tenantId: targetWid,
                role: 'superadmin',
                email: adminEmail,
              };
              setProfile(merged);
              localStorage.setItem('alshams_profile', JSON.stringify(merged));
              setActiveView('home');
              if (targetWid) {
                hydrateWorkshopIntoDexie(targetWid, { asSuperAdmin: true, userEmail: adminEmail }).catch(() => {});
              }
            }}
          />
        )}

        {activeView === 'marketplace' && (
          <MarketplaceView
            profile={profile}
            onNavigateHome={goHome}
            onOpenStoreModal={() => handleOpenArtisanStore('products')}
          />
        )}

        {activeView === 'family' && (
          <FamilyCommunityView
            profile={profile}
            isSwitchedWorkshop={Boolean(switchedWorkshopContext)}
            onOpenMemberStore={(slug, role) => {
              if (role === 'supplier') {
                navigateCleanPath(`/supplier/${encodeURIComponent(slug)}`);
                setActiveRoute({ type: 'supplier_store', slug });
              } else {
                navigateCleanPath(`/store/${encodeURIComponent(slug)}`);
                setActiveRoute({ type: 'store', slug });
              }
            }}
          />
        )}

        {activeView === 'personal_profile' && (
          <MemberPersonalProfileView
            mode="page"
            targetMemberId={profile.workshopId || profile.id || profile.email}
            currentUserProfile={profile}
            onGoBack={navigateBack}
            onGoHome={goHome}
            onOpenStore={(slug, role) => {
              if (role === 'supplier') {
                navigateCleanPath(`/supplier/${encodeURIComponent(slug)}`);
                setActiveRoute({ type: 'supplier_store', slug });
              } else {
                navigateCleanPath(`/store/${encodeURIComponent(slug)}`);
                setActiveRoute({ type: 'store', slug });
              }
            }}
          />
        )}

        {activeView === 'my_subscriptions' && (
          <MySubscriptionsPage
            profile={profile}
            onGoBack={navigateBack}
            onGoHome={goHome}
            onSaved={() => {
              setDismissedPackageOnboarding(true);
            }}
          />
        )}

        {activeView === 'executive_brief' && (
          <ArtisanExecutiveBriefView
            profile={profile}
            onGoBack={navigateBack}
            onGoHome={goHome}
            onNavigateToView={(v) => navigateTo(v as ActiveView)}
          />
        )}

        {activeView === 'supplier_executive_brief' && (
          <SupplierExecutiveBriefView
            profile={profile}
            onGoBack={navigateBack}
            onGoHome={goHome}
            onNavigateToView={(v) => navigateTo(v as ActiveView)}
          />
        )}

        {activeView === 'guide_start' && (
          <StartWorkshopGuidePage
            audience={profile.accountRole === 'supplier' ? 'supplier' : 'artisan'}
            onExecuteAction={(actionKey) => {
              switch (actionKey) {
                case 'nav_materials': navigateTo('materials'); break;
                case 'nav_unified_materials': handleNavigateToUnifiedMaterials(); break;
                case 'nav_calculator': navigateTo('calculator'); break;
                case 'nav_archive': navigateTo('archive'); break;
                case 'nav_suppliers': navigateTo('suppliers'); break;
                case 'nav_customers': navigateTo('customers'); break;
                case 'nav_treasuries': navigateTo('treasuries'); break;
                case 'open_artisan_store_products': handleOpenArtisanStore('studio'); break;
                case 'sup_catalog': navigateTo('supplier_catalog'); break;
                case 'sup_unified_materials': handleNavigateToUnifiedMaterials(); break;
                case 'sup_storefront': setIsSupplierStoreModalOpen(true); break;
                case 'sup_customers': navigateTo('supplier_customers'); break;
                case 'sup_warehouse_erp': navigateTo('supplier_warehouse_erp'); break;
                case 'sup_finance': navigateTo('supplier_finance'); break;
                case 'sup_erp_hub': navigateTo('supplier_erp_hub'); break;
                default: break;
              }
            }}
          />
        )}

        {activeView === 'guide_daily' && (
          <DailyRoutineGuidePage
            audience={profile.accountRole === 'supplier' ? 'supplier' : 'artisan'}
            onExecuteAction={(actionKey) => {
              switch (actionKey) {
                case 'modal_supplier_invoice': setIsNewSupplierOpen(true); break;
                case 'nav_purchases': navigateTo('purchases'); break;
                case 'modal_admin_costs': setIsAdminExpensesOpen(true); break;
                case 'nav_work_orders': handleNavigateToWorkOrders(); break;
                case 'modal_inv_products': navigateTo('finished_products'); break;
                case 'nav_sales': navigateTo('sales'); break;
                case 'open_artisan_store_orders': handleOpenArtisanStore('orders'); break;
                case 'sup_pos': navigateTo('supplier_pos'); break;
                case 'sup_orders': navigateTo('supplier_orders'); break;
                case 'sup_warehouse_erp': navigateTo('supplier_warehouse_erp'); break;
                case 'sup_catalog': navigateTo('supplier_catalog'); break;
                case 'sup_finance': navigateTo('supplier_finance'); break;
                case 'sup_executive_brief': navigateTo('supplier_executive_brief'); break;
                default: break;
              }
            }}
          />
        )}

        {activeView === 'inventory_materials' && profile && (
          <MaterialsInventoryModal
            isOpen={true}
            asPage={true}
            onClose={goHome}
            profile={profile}
            onOpenPurchaseForMaterial={(item) =>
              handleOpenPurchaseForMaterial({
                materialId: item.id,
                materialName: item.name,
                supplierId: item.supplier_id,
                unitCost: item.costPrice || item.purchase_price,
                unitName: item.unit,
              })
            }
          />
        )}

        {activeView === 'inventory_audit' && profile && (
          <InventoryLedgerModal
            isOpen={true}
            asPage={true}
            onClose={goHome}
            profile={profile}
            onOpenMaterialsView={() => navigateTo('materials')}
          />
        )}

        {activeView === 'finished_products' && profile && (
          <ProductsInventoryModal
            isOpen={true}
            asPage={true}
            onClose={goHome}
            profile={profile}
            onNavigateToCalculator={() => navigateTo('calculator')}
            onNavigateToWorkOrders={() => handleNavigateToWorkOrders()}
          />
        )}

        {activeView === 'supplier_catalog' && (
          <SupplierCatalogView
            profile={profile}
            initialOpenUnifiedPicker={openUnifiedPickerOnEnter}
            onResetOpenUnifiedPicker={() => setOpenUnifiedPickerOnEnter(false)}
            onGoBack={navigateBack}
            onGoHome={goHome}
          />
        )}

        {activeView === 'supplier_orders' && (
          <SupplierOrdersView
            profile={profile}
            onGoBack={navigateBack}
            onGoHome={goHome}
          />
        )}

        {activeView === 'supplier_customers' && (
          <SupplierCustomersView
            profile={profile}
            onGoBack={navigateBack}
            onGoHome={goHome}
          />
        )}

        {activeView === 'supplier_finance' && (
          <SupplierFinanceView
            profile={profile}
            onGoBack={navigateBack}
            onGoHome={goHome}
          />
        )}

        {activeView === 'supplier_erp_hub' && (
          <SupplierErpHubView
            profile={profile}
            onGoBack={navigateBack}
            onGoHome={goHome}
            onNavigateToPos={(bId) => {
              setErpSelectedBranchId(bId);
              navigateTo('supplier_pos');
            }}
            onNavigateToWarehouse={(bId) => {
              setErpSelectedBranchId(bId);
              navigateTo('supplier_warehouse_erp');
            }}
            onNavigateToHrTerminal={(bId) => {
              setErpSelectedBranchId(bId);
              navigateTo('supplier_hr_terminal');
            }}
          />
        )}

        {activeView === 'supplier_pos' && (
          <SupplierPosView
            profile={profile}
            initialBranchId={erpSelectedBranchId}
            onGoBack={navigateBack}
            onGoHome={goHome}
          />
        )}

        {activeView === 'supplier_warehouse_erp' && (
          <SupplierBranchesWarehouseView
            profile={profile}
            initialBranchId={erpSelectedBranchId}
            onGoBack={navigateBack}
            onGoHome={goHome}
          />
        )}

        {activeView === 'supplier_hr_terminal' && (
          <SupplierHrTerminalView
            profile={profile}
            initialBranchId={erpSelectedBranchId}
            onGoBack={navigateBack}
            onGoHome={goHome}
            onDeviceLocked={() => setLockedTerminal(getLockedTerminalConfig())}
          />
        )}
          </Suspense>
        </div>

        {/* Persistent Orange Suppliers Market Footer Strip on Supplier Sub-pages */}
        {profile &&
          !isUserAdmin(profile) &&
          profile.accountRole === 'supplier' &&
          !switchedWorkshopContext &&
          activeView !== 'home' &&
          activeView !== 'suppliers_market' && (
            <footer className="max-w-7xl mx-auto mt-8 pt-2">
              <div className="rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-bold text-[#475569] dark:text-[#CBD5E1]">
                  تنقل سريع لسوق موردين الشمساوية أو معاينة متجرك كما يظهر للجمهور:
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const slug =
                        profile.storeSlug ||
                        profile.store_slug ||
                        profile.workshopId ||
                        profile.id ||
                        'supplier';
                      navigateCleanPath(`/supplier/${encodeURIComponent(slug)}`);
                      setActiveRoute({ type: 'supplier_store', slug });
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <ExternalLink className="w-4 h-4 text-[#EA580C]" />
                    <span>عرض متجري للجمهور</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('suppliers_market')}
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition shadow-sm"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>موردين الشمساوية</span>
                  </button>
                </div>
              </div>
            </footer>
          )}
      </main>

      {/* Unified Single Shamousa Chat — Strictly ONE chat; orb & widget follow Shamousa activation in ANY package mix and stay completely hidden when Shamousa is off */}
      {profile &&
        activeView !== 'ai_agent' &&
        activeView !== 'my_store_studio' &&
        shouldShowShamousaUi(
          userSubscription,
          (profile as any)?.accountRole === 'supplier' ? 'supplier' : 'artisan',
          isUserAdmin(profile),
          featureFlags.aiAssistantsEnabled
        ) && (
          <Suspense fallback={null}>
            <ShamousaChatWidget
              profile={profile}
              activeView={activeView}
              hideFloatingLauncher={activeView === 'family' || isSidebarOpen}
              onOpenFalcon={() => navigateTo('ai_agent')}
              isAnyModalOpen={isAnyModalOpen || isSidebarOpen}
              onNavigateView={(target) => {
                if (target === 'direct_product_prefill') {
                  setOpenDirectProductOnCatalogEnter(true);
                  handleNavigateToCatalog('catalog');
                  window.setTimeout(() => {
                    window.dispatchEvent(new CustomEvent('alshams_open_quick_direct_product'));
                  }, 140);
                } else if (target === 'catalog') {
                  handleNavigateToCatalog('catalog');
                } else if (target === 'store') {
                  handleOpenArtisanStore('products');
                } else if (target === 'my_orders') {
                  handleOpenArtisanStore('orders');
                } else if (target === 'unified_materials') {
                  handleNavigateToUnifiedMaterials();
                } else if (target === 'marketplace') {
                  navigateTo('marketplace');
                } else if (target === 'suppliers_market') {
                  navigateTo('suppliers_market');
                } else if (target === 'customers') {
                  navigateTo('customers');
                } else if (target === 'calculator') {
                  navigateTo('calculator');
                } else if (target === 'my_subscriptions') {
                  navigateTo('my_subscriptions');
                } else {
                  navigateTo(target as any);
                }
              }}
            />
          </Suspense>
        )}

      <Suspense fallback={null}>
      {/* Sidebar Drawer Navigation */}
      <SidebarDrawer
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
          profile={profile}
          activeView={activeView}
          onNavigateToCatalog={handleNavigateToCatalog}
          onOpenArtisanStore={handleOpenArtisanStore}
          onSelectView={(v) => {
            if (v === 'appeals') {
              setAdminInitialTab('appeals');
              setAdminNavNonce((n) => n + 1);
              navigateTo('appeals');
            } else if (v === 'messaging') {
              setAdminInitialTab('messaging');
              setAdminNavNonce((n) => n + 1);
              navigateTo('messaging');
            } else if (v === 'materials' && isUserAdmin(profile) && !switchedWorkshopContext) {
              setAdminInitialTab('materials');
              setAdminNavNonce((n) => n + 1);
              navigateTo('admin');
            } else if (v === 'catalog' && isUserAdmin(profile) && !switchedWorkshopContext) {
              setAdminInitialTab('products');
              setAdminNavNonce((n) => n + 1);
              navigateTo('admin');
            } else if (v === 'hr' && isUserAdmin(profile) && !switchedWorkshopContext) {
              setAdminInitialTab('contacts');
              setAdminNavNonce((n) => n + 1);
              navigateTo('admin');
            } else if (v === 'treasuries' && isUserAdmin(profile) && !switchedWorkshopContext) {
              setAdminInitialTab('treasuries');
              setAdminNavNonce((n) => n + 1);
              navigateTo('admin');
            } else if (v === 'currency_rates') {
              setIsExchangeRatesOpen(true);
            } else if (v === 'expenses') {
              setIsAdminExpensesOpen(true);
            } else if (v === 'inventory') {
              setIsMaterialsModalOpen(true);
            } else if (v === 'marketplace') {
              navigateTo('marketplace');
            } else if (v === 'store') {
              handleOpenArtisanStore('products');
            } else if (v === 'my_orders') {
              handleOpenArtisanStore('orders');
            } else if (v === 'unified_materials') {
              handleNavigateToUnifiedMaterials();
            } else if (v === 'catalog') {
              handleNavigateToCatalog('catalog');
            } else {
              navigateTo(v as ActiveView);
            }
            setIsSidebarOpen(false);
          }}
          unreadNotificationsCount={
            notifications.filter((n) => !n.isRead).length + (isUserAdmin(profile) ? adminAlerts.length : 0)
          }
          unreadMessagesCount={unreadMessagesCount}
          onOpenNotifications={() => {
            loadSearchCacheAndNotifications();
            if (isUserAdmin(profile)) loadAdminAlerts();
            setNotificationsInitialTab(isUserAdmin(profile) ? 'admin' : 'notifications');
            setIsNotificationsOpen(true);
          }}
          onOpenMessagesHub={() => {
            setNotificationsInitialTab('messages');
            setIsMessagesHubOpen(true);
          }}
          onOpenProfileSettings={() => setIsProfileSettingsOpen(true)}
          onOpenCraftsSelector={() => setIsCraftsSelectorOpen(true)}
          onOpenUserGuide={(sec) => {
            setUserGuideSection(sec);
            setIsUserGuideOpen(true);
          }}
          onOpenCloudMigration={() => setIsCloudMigrationOpen(true)}
          onOpenSyncCenter={() => setIsSyncCenterOpen(true)}
          onOpenSupport={() => setIsSupportOpen(true)}
          onStartTour={() => setIsTourOpen(true)}
          onOpenPermissionsModal={() => setIsPermissionsModalOpen(true)}
          onToggleDarkMode={handleToggleTheme}
          isDarkMode={isDarkMode}
          themeMode={themeMode}
          onSelectThemeMode={setThemeMode}
          isPerformanceMode={isPerformanceMode}
          onTogglePerformanceMode={handleTogglePerformanceMode}
          onLogout={handleLogout}
        />

      {/* نافذة اختيار الباقات للأعضاء القدام عند أول دخول (عرض الإطلاق المجاني لفترة محدودة) */}
      {!dismissedPackageOnboarding &&
        shouldPromptExistingUserForPackages(profile, userSubscription) && (
          <Suspense fallback={null}>
            <PackageSelectionOnboardingModal
              profile={profile}
              isOpen={true}
              onComplete={() => setDismissedPackageOnboarding(true)}
            />
          </Suspense>
        )}

      {/* Global Search Modal */}
      {isSearchOpen && (
        <GlobalSearchModal
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          cache={searchCache}
          onSelectResult={(category: string, item: any, extra?: any) => {
            if (category === 'screens' && item?.targetView) {
              navigateTo(item.targetView as ActiveView);
            } else if (category === 'products' && (item.id || item.productName)) {
              handleSelectRecordToLoad(item);
            } else if (extra?.view) {
              navigateTo(extra.view as ActiveView);
            }
            setIsSearchOpen(false);
          }}
        />
      )}

      {/* Unified Alerts & Messages Modal (مركز التنبيهات الموحد) */}
      {(isNotificationsOpen || isMessagesHubOpen) && (
        <UnifiedAlertsModal
          isOpen={isNotificationsOpen || isMessagesHubOpen}
          onClose={() => {
            setIsNotificationsOpen(false);
            setIsMessagesHubOpen(false);
          }}
          initialTab={isMessagesHubOpen ? 'messages' : notificationsInitialTab}
          notifications={notifications}
          adminAlerts={isUserAdmin(profile) ? adminAlerts : []}
          onDismissAdminAlert={handleDismissAdminAlert}
          onNavigateToAdminTab={(tab) => {
            setAdminInitialTab(tab as any);
            setAdminNavNonce((n) => n + 1);
            navigateTo('admin');
          }}
          onNavigateToView={(v) => navigateTo(v as ActiveView)}
          profile={profile}
          unreadMessagesCount={unreadMessagesCount}
          onRefreshNotifications={loadSearchCacheAndNotifications}
          onNavigateToOrder={() => navigateTo('sales')}
          onNavigateToInventory={() => navigateTo('materials')}
          onReceiptUpdate={() => {
            loadAnnouncements();
            loadAdminInboxUnreadCount();
          }}
        />
      )}

      {/* Unified Settings & Permissions Hub Modal («الإعدادات والأذونات») */}
      {isProfileSettingsOpen && (
        <ProfileSettingsModal
          isOpen={isProfileSettingsOpen}
          onClose={() => setIsProfileSettingsOpen(false)}
          profile={profile}
          onProfileUpdated={(updated: UserProfile) => {
            setProfile(updated);
            localStorage.setItem('alshams_profile', JSON.stringify(updated));
          }}
          isPerformanceMode={isPerformanceMode}
          onTogglePerformanceMode={handleTogglePerformanceMode}
          themeMode={themeMode}
          onSelectThemeMode={setThemeMode}
          onOpenSyncCenter={() => setIsSyncCenterOpen(true)}
          onOpenPersonalProfile={() => navigateTo('personal_profile')}
        />
      )}

      {/* Crafts Selector Modal */}
      {isCraftsSelectorOpen && (
        <CraftsSelectorModal
          isOpen={isCraftsSelectorOpen}
          onClose={() => setIsCraftsSelectorOpen(false)}
          workshop={profile}
          onCraftsUpdated={(selectedCrafts: string[]) => {
            const updated = { ...profile, selectedCrafts };
            setProfile(updated);
            localStorage.setItem('alshams_profile', JSON.stringify(updated));
          }}
        />
      )}

      {/* User Guide Modal */}
      {isUserGuideOpen && (
        <UserGuideModal
          isOpen={isUserGuideOpen}
          onClose={() => {
            setIsUserGuideOpen(false);
            setUserGuideSection(undefined);
          }}
          initialSectionId={userGuideSection}
        />
      )}

      {/* Cloud Migration Modal */}
      {isCloudMigrationOpen && (
        <CloudMigrationModal
          isOpen={isCloudMigrationOpen}
          onClose={() => setIsCloudMigrationOpen(false)}
          workshopId={getCachedCurrentWorkshopId(profile)}
          userEmail={profile.email}
          onMigrationComplete={() => {
            getCurrentWorkshopId(profile)
              .then((wid) => flushProductSync(wid))
              .catch(() => {});
          }}
        />
      )}

      {/* Unified Sync & Notifications Center Modal */}
      {isSyncCenterOpen && (
        <Suspense fallback={null}>
          <AdminSyncCenterModal
            isOpen={isSyncCenterOpen}
            onClose={() => setIsSyncCenterOpen(false)}
            workshopId={getCachedCurrentWorkshopId(profile)}
            userEmail={profile.email}
            isSuperAdmin={isUserAdmin(profile)}
            onOpenDetailedWorkshopBackup={() => setIsCloudMigrationOpen(true)}
          />
        </Suspense>
      )}

      {/* Support & Community Modal */}
      {isSupportOpen && (
        <SupportModal
          isOpen={isSupportOpen}
          onClose={() => setIsSupportOpen(false)}
          profile={profile}
        />
      )}

      {/* Interactive Tour Modal */}
      {isTourOpen && (
        <InteractiveTourModal
          isOpen={isTourOpen}
          onClose={() => setIsTourOpen(false)}
          profile={profile}
          onNavigateToCalculator={() => navigateTo('calculator')}
        />
      )}

      {/* Exchange Rates Modal */}
      {isExchangeRatesOpen && (
        <ExchangeRatesModal
          isOpen={isExchangeRatesOpen}
          onClose={() => setIsExchangeRatesOpen(false)}
          profile={profile}
        />
      )}

      {/* Dedicated Materials Inventory Modal (جدول materials) */}
      {isMaterialsModalOpen && profile && (
        <MaterialsInventoryModal
          isOpen={isMaterialsModalOpen}
          onClose={() => setIsMaterialsModalOpen(false)}
          profile={profile}
          onOpenPurchaseForMaterial={(item) =>
            handleOpenPurchaseForMaterial({
              materialId: item.id,
              materialName: item.name,
              supplierId: item.supplier_id,
              unitCost: item.costPrice || item.purchase_price,
              unitName: item.unit,
            })
          }
        />
      )}

      {/* Dedicated Products Inventory Modal */}
      {isProductsModalOpen && profile && (
        <ProductsInventoryModal
          isOpen={isProductsModalOpen}
          onClose={() => setIsProductsModalOpen(false)}
          profile={profile}
          onNavigateToCalculator={() => {
            setIsProductsModalOpen(false);
            navigateTo('calculator');
          }}
          onNavigateToWorkOrders={() => {
            setIsProductsModalOpen(false);
            handleNavigateToWorkOrders();
          }}
        />
      )}

      {/* Inventory Ledger Modal */}
      {isInventoryLedgerOpen && (
        <InventoryLedgerModal
          isOpen={isInventoryLedgerOpen}
          onClose={() => setIsInventoryLedgerOpen(false)}
          profile={profile}
        />
      )}

      {/* Admin Expenses Modal */}
      {isAdminExpensesOpen && (
        <AdminExpensesModal
          isOpen={isAdminExpensesOpen}
          onClose={() => setIsAdminExpensesOpen(false)}
          profile={profile}
        />
      )}

      {/* WhatsApp Quote Drawer */}
      {isQuoteDrawerOpen && (
        <WhatsAppQuoteDrawer
          isOpen={isQuoteDrawerOpen}
          onClose={() => {
            setIsQuoteDrawerOpen(false);
            setQuoteRecord(null);
          }}
          record={quoteRecord}
          profile={profile}
        />
      )}

      {/* Quick Creation Modals */}
      {isNewMaterialOpen && (
        <UnifiedNewMaterialModal
          isOpen={isNewMaterialOpen}
          onClose={() => setIsNewMaterialOpen(false)}
          workshopId={profile.workshopId || profile.tenantId || profile.id}
          actorName={profile.brandName || profile.artistName || 'ورشة'}
          currencySymbol={profile.currencySymbol || 'ج.م'}
          onCreated={() => {
            loadSearchCacheAndNotifications();
            window.dispatchEvent(new CustomEvent('alshams_materials_changed'));
          }}
        />
      )}

      {isNewClientOpen && (
        <NewClientModal
          isOpen={isNewClientOpen}
          onClose={() => setIsNewClientOpen(false)}
          profile={profile}
          onSuccess={() => {}}
        />
      )}

      {isNewSupplierOpen && (
        <NewSupplierModal
          isOpen={isNewSupplierOpen}
          onClose={() => setIsNewSupplierOpen(false)}
          profile={profile}
          onSuccess={() => {}}
        />
      )}

      {isNewEmployeeOpen && (
        <NewEmployeeModal
          isOpen={isNewEmployeeOpen}
          onClose={() => setIsNewEmployeeOpen(false)}
          profile={profile}
          onSuccess={() => {}}
        />
      )}


      {/* Legacy fallback kept inactive: My Store & My Orders now open as full pages via activeView */}
      {isArtisanStoreModalOpen && (
        <ArtisanStorefrontModal
          isOpen={isArtisanStoreModalOpen}
          displayMode="page_store"
          onClose={() => {
            setIsArtisanStoreModalOpen(false);
            setSelectedStoreOrderId(undefined);
          }}
          profile={profile}
          initialOrderId={selectedStoreOrderId}
          initialTab={artisanStoreInitialTab}
          onOpenOrdersPage={() => {
            setIsArtisanStoreModalOpen(false);
            navigateTo('my_orders');
          }}
          onOpenCalculatorForRecord={(rec: any) => {
            setCalculatorInitialRecord(rec);
            navigateTo('calculator');
            setIsArtisanStoreModalOpen(false);
          }}
          onOpenPersonalProfile={() => {
            setIsArtisanStoreModalOpen(false);
            navigateTo('personal_profile');
          }}
        />
      )}

      {/* Supplier Storefront Config & QR Modal */}
      {isSupplierStoreModalOpen && (
        <SupplierStorefrontModal
          isOpen={isSupplierStoreModalOpen}
          onClose={() => setIsSupplierStoreModalOpen(false)}
          profile={profile}
          onProfileUpdated={(updated) => {
            setProfile(updated);
            localStorage.setItem('alshams_profile', JSON.stringify(updated));
          }}
          onOpenPersonalProfile={() => {
            setIsSupplierStoreModalOpen(false);
            navigateTo('personal_profile');
          }}
          onPreviewPublicStore={(slug) => {
            setIsSupplierStoreModalOpen(false);
            navigateCleanPath(`/supplier/${encodeURIComponent(slug)}`);
            setActiveRoute({ type: 'supplier_store', slug });
          }}
        />
      )}

      {/* Permissions & Background Onboarding Modal */}
      {isPermissionsModalOpen && (
        <PermissionsOnboardingModal
          isOpen={isPermissionsModalOpen}
          onClose={() => setIsPermissionsModalOpen(false)}
          isInitialOnboarding={typeof window !== 'undefined' && !localStorage.getItem('alshams_permissions_prompted')}
          profile={profile}
        />
      )}

      {/* Global Full-Screen Theme Store (Artisan / Supplier / Super Admin) */}
      {isGlobalThemeStoreOpen && profile && (
        <UnifiedThemeStoreModal
          isOpen={isGlobalThemeStoreOpen}
          onClose={() => setIsGlobalThemeStoreOpen(false)}
          onGoHome={() => {
            setIsGlobalThemeStoreOpen(false);
            navigateTo('home');
          }}
          activeThemeId={normalizeStorefrontThemeId(
            (profile as any)?.accountRole === 'supplier'
              ? (() => {
                  try {
                    const raw = localStorage.getItem('alshams_supplier_profile');
                    return raw ? JSON.parse(raw)?.storeConfig?.themePreset : undefined;
                  } catch {
                    return undefined;
                  }
                })()
              : getStoredArtisanStoreConfig(profile.tenantId || profile.workshopId || profile.id || '').themePreset
          )}
          storeName={profile.brandName || profile.artistName || 'متجري'}
          storeLogo={(profile as any)?.logo_url || profile.logoUrl || profile.logoBase64 || '/alshams_falcon_emblem.png'}
          currencySymbol={profile.currencySymbol || 'ج.م'}
          audience={(profile as any)?.accountRole === 'supplier' ? 'supplier' : 'artisan'}
          isSuperAdmin={isUserAdmin(profile)}
          adminEmail={profile.email}
          onApplyTheme={(id, nextOverrides) => {
            applyStoreThemeFromGlobalModal(id, { overrides: nextOverrides });
            setIsGlobalThemeStoreOpen(false);
          }}
        />
      )}
      </Suspense>

      {globalThemeStoreToast && (
        <div
          dir="rtl"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] px-4 py-2.5 rounded-2xl bg-[#0C1427] dark:bg-[#F7F3EA] text-[#F7F3EA] dark:text-[#0C1427] text-xs sm:text-sm font-black shadow-2xl border border-[#EA580C]/50 flex items-center gap-2 max-w-[92vw]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#FBBF24] dark:text-[#EA580C] shrink-0" />
          <span className="truncate">{globalThemeStoreToast}</span>
        </div>
      )}

      {/* Single Unified Al-Shamsawya Floating Jewel (Web + Android APK — 11 Radial Quick Actions) */}
      {profile && (
        <Suspense fallback={null}>
          <AlShamsJewel
            unreadNotificationsCount={
              notifications.filter((n) => !n.isRead).length + (isUserAdmin(profile) ? adminAlerts.length : 0)
            }
            unreadAdminMessagesCount={unreadMessagesCount}
            unreadFamilyMessagesCount={unreadFamilyMessagesCount}
            notificationSummary={jewelNotificationSummary}
            isSupplier={profile.accountRole === 'supplier'}
            isSuperAdmin={isUserAdmin(profile)}
            userAvatarUrl={(profile as any)?.personalAvatar || (profile as any)?.logo_url || profile.logoUrl || profile.logoBase64}
            brandLogoUrl={(profile as any)?.logo_url || profile.logoUrl || profile.logoBase64}
            artistName={profile.artistName || profile.brandName}
            onAction={(actionId) => {
              const isSup = profile.accountRole === 'supplier';
              const isAdmin = isUserAdmin(profile);
              switch (actionId) {
                case 'notifications':
                  loadSearchCacheAndNotifications();
                  if (isAdmin) loadAdminAlerts();
                  setNotificationsInitialTab(isAdmin ? 'admin' : 'notifications');
                  setIsNotificationsOpen(true);
                  break;
                case 'shamousa':
                  window.dispatchEvent(new CustomEvent('alshams_open_shamousa'));
                  break;
                case 'falcon':
                  navigateTo('ai_agent');
                  break;
                case 'store_orders':
                  if (isSup) {
                    navigateTo('supplier_orders');
                  } else {
                    handleOpenArtisanStore('orders');
                  }
                  break;
                case 'admin_messages':
                  if (isAdmin && !switchedWorkshopContext) {
                    setAdminInitialTab('messaging');
                    setAdminNavNonce((n) => n + 1);
                    navigateTo('messaging');
                  } else {
                    setNotificationsInitialTab('messages');
                    setIsMessagesHubOpen(true);
                  }
                  break;
                case 'family':
                  navigateTo('family');
                  break;
                case 'customers':
                  navigateTo(isSup ? 'supplier_customers' : 'customers');
                  break;
                case 'quick_product':
                  if (isSup) {
                    setOpenUnifiedPickerOnEnter(true);
                    navigateTo('supplier_catalog');
                  } else {
                    setOpenDirectProductOnCatalogEnter(true);
                    handleNavigateToCatalog('catalog');
                    window.setTimeout(() => {
                      window.dispatchEvent(new CustomEvent('alshams_open_quick_direct_product'));
                    }, 140);
                  }
                  break;
                case 'add_workshop':
                  if (isAdmin && !switchedWorkshopContext) {
                    setAdminInitialTab('workshops');
                    setAdminNavNonce((n) => n + 1);
                    navigateTo('admin');
                    window.setTimeout(() => {
                      window.dispatchEvent(new CustomEvent('alshams_open_new_workshop'));
                    }, 180);
                  } else {
                    setIsCraftsSelectorOpen(true);
                  }
                  break;
                case 'account_settings':
                  navigateTo('personal_profile');
                  break;
                case 'home':
                  goHome();
                  break;
              }
            }}
          />
        </Suspense>
      )}

      {/* Offline / Online Status Banner */}
      <OfflineIndicator />
    </div>
  );
};

export default App;
