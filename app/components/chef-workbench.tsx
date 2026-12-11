"use client";

import "../styles/chef.css";
import { ArchiveCardArc, ArchiveSideNotes, MenuCardCourses } from "./menu-card-content";

import { ChangeEvent, CSSProperties, FormEvent, PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { kitchenDate, courseForRecipe, procurementKey } from "../kitchen-domain";
import { type Dish, type Ingredient } from "../menu";
import { normalizeIngredientAmount } from "../ingredient-units";
import { DataTransferPanel } from "./data-transfer-panel";
import { DeleteOrderDialog } from "./delete-order-dialog";
import { DietaryTagNormalizer } from "./dietary-tag-normalizer";
import { ImageDropField } from "./image-drop-field";
import { InviteQrDialog } from "./invite-qr-dialog";
import { MenuFontLibrary } from "./menu-font-library";
import { StatusUpdateDialog } from "./status-update-dialog";
import { StoryGalleryManager } from "./story-gallery-manager";
import { prepareMenuArtworkForExport } from "../menu-export";
import { normalizedIngredientName, prepActionForIngredient, shoppingLocation } from "../procurement-domain";
import { productionItemsForOrder } from "../production-menu";
import { PUBLIC_SITE_ORIGIN } from "../site-origin";
import { menuFontCss, type MenuFont } from "../menu-fonts-shared";
import {
  clamp,
  createCroppedCoverFile,
  defaultImageCrop,
  dishImageStyle,
  findSmartImageCrop,
  parseImageCrop,
  serializeImageCrop,
} from "../image-crop";
import {
  banquetCourses,
  banquetFonts,
  banquetTemplates,
  categoryEmoji,
  cookingStages,
  createClientRowId,
  defaultBanquetFont,
  defaultFontForTemplate,
  dishThumbnailUrl,
  formatAmount,
  formatClockMinutes,
  formatCountdown,
  isActiveKitchenOrder,
  isArchivedOrder,
  newIngredientRow,
  parseDishSnapshot,
  parseItems,
  parsePublishedMenu,
  sortBanquetItemsByCourse,
  statusLabel,
  statusProgressIndex,
  statusUpdateActionLabel,
  statusUpdateNotes,
  statusUpdateSuccessNotice,
  validBanquetFonts,
} from "../kitchen-helpers";
import type {
  BanquetCourse,
  BanquetDraft,
  BanquetFontId,
  BanquetItem,
  BanquetTemplate,
  BulkRecipePreview,
  BulkRecipeResult,
  ChefView,
  DinnerInvite,
  DinnerJournal,
  ImageCrop,
  IngredientRow,
  ManagedDish,
  MenuCategory,
  Order,
  PantryItem,
  PublishedMenu,
  RecipeDraft,
  RecipeScreenshot,
  SharedDinner,
  StatusUpdateDraft,
} from "../kitchen-types";

export default function ChefWorkbench({ chefUser = "", showChefLogout = true }: { chefUser?: string; showChefLogout?: boolean }) {
  const dishFormRef = useRef<HTMLFormElement>(null);
  const pantryBoxRef = useRef<HTMLDivElement>(null);
  const banquetPreviewRef = useRef<HTMLDivElement>(null);
  const coverImageRef = useRef<HTMLImageElement>(null);
  const coverDragRef = useRef<{ pointerId: number; clientX: number; clientY: number; crop: ImageCrop } | null>(null);
  const recipeScreenshotUrlsRef = useRef<string[]>([]);
  const shoppingRequestChainsRef = useRef<Record<string, Promise<void>>>({});
  const ordersEtagRef = useRef("");
  const dishesEtagRef = useRef("");
  const chefSubmitTapRef = useRef({ count: 0, lastAt: 0 });
  const [chefView, setChefView] = useState<ChefView>("accepting");
  const [orders, setOrders] = useState<Order[]>([]);
  const [customDishes, setCustomDishes] = useState<ManagedDish[]>([]);
  const [featuredOrder, setFeaturedOrder] = useState<string[]>([]);
  const [featuredOrderSaving, setFeaturedOrderSaving] = useState(false);
  const [managedCategories, setManagedCategories] = useState<MenuCategory[]>([]);
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);
  const [pantryOpen, setPantryOpen] = useState(false);
  const [pantryEditDraft, setPantryEditDraft] = useState<{ id: string; action: "set" | "consume"; amount: string } | null>(null);
  const [pantrySaving, setPantrySaving] = useState(false);
  const [editingDish, setEditingDish] = useState<ManagedDish | null>(null);
  const [shoppingChecks, setShoppingChecks] = useState<Record<string, boolean>>({});
  const [shoppingScope, setShoppingScope] = useState("all");
  const [ingredientRows, setIngredientRows] = useState<IngredientRow[]>([newIngredientRow()]);
  const [imagePreview, setImagePreview] = useState("");
  const [imageCrop, setImageCrop] = useState<ImageCrop>(defaultImageCrop);
  const [autoCropPending, setAutoCropPending] = useState(false);
  const [cropMode, setCropMode] = useState<"" | "auto" | "manual" | "saved">("");
  const [networkImageUrl, setNetworkImageUrl] = useState("");
  const [networkPreviewState, setNetworkPreviewState] = useState<"" | "loading" | "ready" | "error">("");
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dishSubmitting, setDishSubmitting] = useState(false);
  const [copyGenerating, setCopyGenerating] = useState<"description" | "slogan" | null>(null);
  const [recipeImporting, setRecipeImporting] = useState(false);
  const [recipeImportText, setRecipeImportText] = useState("");
  const [recipeScreenshots, setRecipeScreenshots] = useState<RecipeScreenshot[]>([]);
  const [recipeDraft, setRecipeDraft] = useState<RecipeDraft | null>(null);
  const [recipeEngine, setRecipeEngine] = useState("Qwen3-VL-Plus");
  const [recipePreferences, setRecipePreferences] = useState("");
  const [bulkRecipeFile, setBulkRecipeFile] = useState<File | null>(null);
  const [bulkRecipePreview, setBulkRecipePreview] = useState<BulkRecipePreview | null>(null);
  const [bulkRecipeResult, setBulkRecipeResult] = useState<BulkRecipeResult | null>(null);
  const [bulkRecipeLoading, setBulkRecipeLoading] = useState<"preview" | "import" | null>(null);
  const [dataImporting, setDataImporting] = useState(false);
  const [recipeLibraryQuery, setRecipeLibraryQuery] = useState("");
  const [recipeLibraryCategory, setRecipeLibraryCategory] = useState("全部分类");
  const [recipeLibraryStatus, setRecipeLibraryStatus] = useState("全部状态");
  const [dishSortMode, setDishSortMode] = useState(false);
  const [selectedRecipeIds, setSelectedRecipeIds] = useState<string[]>([]);
  const [bulkCategoryTarget, setBulkCategoryTarget] = useState("");
  const [bulkCategorySaving, setBulkCategorySaving] = useState(false);
  const [dishCategorySelection, setDishCategorySelection] = useState("");
  const [customDishCategory, setCustomDishCategory] = useState("");
  const [invites, setInvites] = useState<DinnerInvite[]>([]);
  const [chefSubmitUnlocked, setChefSubmitUnlocked] = useState(false);
  const [sharedSubmitInviteId, setSharedSubmitInviteId] = useState("");
  const [chefSharedAddDishId, setChefSharedAddDishId] = useState<Record<string, string>>({});
  const [chefSharedBusy, setChefSharedBusy] = useState(false);
  const [journals, setJournals] = useState<DinnerJournal[]>([]);
  const [inviteDate, setInviteDate] = useState(() => kitchenDate());
  const [inviteCreating, setInviteCreating] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<DinnerInvite | null>(null);
  const [createdInviteUrl, setCreatedInviteUrl] = useState("");
  const [qrInvite, setQrInvite] = useState<DinnerInvite | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrGenerating, setQrGenerating] = useState(false);
  const [qrSharing, setQrSharing] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [orderPendingDelete, setOrderPendingDelete] = useState<Order | null>(null);
  const [orderDeleting, setOrderDeleting] = useState(false);
  const [orderArchiving, setOrderArchiving] = useState("");
  
  const [cookingChecks, setCookingChecks] = useState<Record<string, boolean>>(() => {
    if (typeof window === "undefined") return {};
    try { return JSON.parse(window.localStorage.getItem("ade-kitchen-cooking-checks") || "{}"); } catch { return {}; }
  });
  const [banquetTemplate, setBanquetTemplate] = useState<BanquetTemplate>("home");
  const banquetTemplateRef = useRef(banquetTemplate);
  const [banquetOrderId, setBanquetOrderId] = useState("");
  const [banquetItems, setBanquetItems] = useState<BanquetItem[]>([]);
  const [banquetDishId, setBanquetDishId] = useState("");
  const [temporaryDishName, setTemporaryDishName] = useState("");
  const [temporaryDishDescription, setTemporaryDishDescription] = useState("");
  const [temporaryDishGenerating, setTemporaryDishGenerating] = useState(false);
  const [banquetTitle, setBanquetTitle] = useState("今晚家宴");
  const [banquetTemplateName, setBanquetTemplateName] = useState(banquetTemplates[0].name);
  const [banquetDate, setBanquetDate] = useState(() => kitchenDate());
  const [banquetTime, setBanquetTime] = useState("18:30");
  const [banquetFontId, setBanquetFontId] = useState<BanquetFontId>(defaultBanquetFont);
  const [banquetShowDescriptions, setBanquetShowDescriptions] = useState(true);
  const [banquetTextScale, setBanquetTextScale] = useState(1);
  const [menuFonts, setMenuFonts] = useState<MenuFont[]>(banquetFonts);
  const [banquetEditorTab, setBanquetEditorTab] = useState<"setup" | "copy" | "dishes">("setup");
  const [banquetPreviewZoom, setBanquetPreviewZoom] = useState<1 | 1.15 | 1.3>(1);
  const [banquetFullscreenOpen, setBanquetFullscreenOpen] = useState(false);
  const [loadedMenuFonts, setLoadedMenuFonts] = useState<Record<string, boolean>>({ "system-serif": true });
  const [loadingMenuFontId, setLoadingMenuFontId] = useState("");
  const [banquetMessage, setBanquetMessage] = useState("为喜欢的人认真做一桌饭");
  const [banquetSubtitle, setBanquetSubtitle] = useState(banquetTemplates[0].subtitle);
  const [banquetOccasion, setBanquetOccasion] = useState(banquetTemplates[0].occasion);
  const [banquetChefCredit, setBanquetChefCredit] = useState("CHEF'S TABLE · 私房呈献");
  const [banquetGuestCount, setBanquetGuestCount] = useState(0);
  const [banquetCourseEdits, setBanquetCourseEdits] = useState<Partial<Record<BanquetCourse, { label: string; english: string }>>>({});
  const [banquetDishEdits, setBanquetDishEdits] = useState<Record<string, { name: string; description: string }>>({});
  const [serviceTime, setServiceTime] = useState("18:30");
  const [menuExporting, setMenuExporting] = useState<"png" | "jpeg" | "pdf" | null>(null);
  const [menuPublishing, setMenuPublishing] = useState(false);
  const [dishTimers, setDishTimers] = useState<Record<string, number>>({});
  const [timerNow, setTimerNow] = useState(() => Date.now());
  const [notice, setNotice] = useState("");
  const [statusUpdateDraft, setStatusUpdateDraft] = useState<StatusUpdateDraft | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [kitchenOpen, setKitchenOpen] = useState(true);
  const [kitchenStatusSaving, setKitchenStatusSaving] = useState(false);

  const [draftReady, setDraftReady] = useState(false);
  const draftCache = useRef<Record<string, { draft: BanquetDraft; revision: number }>>({});
  const draftQueue = useRef(Promise.resolve());
  const draftBlocked = useRef(new Set<string>());
  const currentDraft = useMemo<BanquetDraft>(() => ({ template: banquetTemplate, items: banquetItems, title: banquetTitle, templateName: banquetTemplateName, date: banquetDate, time: banquetTime, message: banquetMessage, subtitle: banquetSubtitle, occasion: banquetOccasion, chefCredit: banquetChefCredit, fontId: banquetFontId, showDescriptions: banquetShowDescriptions, textScale: banquetTextScale, guestCount: banquetGuestCount, courseEdits: banquetCourseEdits, dishEdits: banquetDishEdits }), [banquetTemplate, banquetItems, banquetTitle, banquetTemplateName, banquetDate, banquetTime, banquetMessage, banquetSubtitle, banquetOccasion, banquetChefCredit, banquetFontId, banquetShowDescriptions, banquetTextScale, banquetGuestCount, banquetCourseEdits, banquetDishEdits]);
  const restoreDraft = (draft: BanquetDraft) => {
    const storedFont = draft.fontId && (validBanquetFonts.has(draft.fontId) || /^custom-[a-f0-9-]{36}$/.test(draft.fontId)) ? draft.fontId : defaultFontForTemplate(draft.template, menuFonts);
    const storedScale = typeof draft.textScale === "number" && Number.isFinite(draft.textScale) ? Math.min(1.4, Math.max(0.8, draft.textScale)) : 1;
    setBanquetTemplate(draft.template); setBanquetItems(draft.items); setBanquetTitle(draft.title); setBanquetTemplateName(draft.templateName); setBanquetDate(draft.date); setBanquetTime(draft.time || "18:30"); setBanquetFontId(storedFont); setBanquetShowDescriptions(draft.showDescriptions !== false); setBanquetTextScale(storedScale); setBanquetMessage(draft.message); setBanquetSubtitle(draft.subtitle); setBanquetOccasion(draft.occasion); setBanquetChefCredit(draft.chefCredit); setBanquetGuestCount(draft.guestCount); setBanquetCourseEdits(draft.courseEdits); setBanquetDishEdits(draft.dishEdits);
  };
  const cacheDraft = (scope: string, draft: BanquetDraft) => {
    draftCache.current[scope] = { draft, revision: draftCache.current[scope]?.revision || 0 };
    try { localStorage.setItem("ade-banquet-recovery:" + scope, JSON.stringify(draftCache.current[scope])); localStorage.setItem("ade-banquet-last", scope); } catch { /* server save still available */ }
  };
  useEffect(() => {
    let active = true;
    void fetch("/api/menu-fonts", { cache: "no-store" }).then(async (response) => {
      const payload = await response.json() as { fonts?: MenuFont[] };
      const fonts = payload.fonts;
      if (!response.ok || !fonts) throw new Error("字体库暂时无法读取");
      if (active) {
        setMenuFonts(fonts);
        setBanquetFontId((current) => fonts.some((font) => font.id === current) ? current : defaultFontForTemplate(banquetTemplateRef.current, fonts));
      }
    }).catch(() => { /* Bundled fonts remain available when the local server is offline. */ });
    return () => { active = false; };
  }, []);
  useEffect(() => { banquetTemplateRef.current = banquetTemplate; }, [banquetTemplate]);
  useEffect(() => {
    let active = true;
    void fetch("/api/menu-drafts", { cache: "no-store" }).then(async response => {
      if (!response.ok) throw new Error("草稿读取失败，请刷新后重试");
      const data = await response.json();
      if (!active) return;
      draftCache.current = data.drafts;
      let scope = "free";
      try { scope = localStorage.getItem("ade-banquet-last") || "free"; } catch { /* no storage */ }
      let saved = draftCache.current[scope];
      try {
        const local = JSON.parse(localStorage.getItem("ade-banquet-recovery:" + scope) || "null");
        if (local && local.revision === (saved?.revision || 0)) { saved = local; draftCache.current[scope] = local; }
      } catch { /* invalid local cache */ }
      if (saved) { setBanquetOrderId(scope === "free" ? "" : scope); restoreDraft(saved.draft); }
      setDraftReady(true);
    }).catch(error => { if (active) setNotice(error.message); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!draftReady) return;
    const scope = banquetOrderId || "free";
    cacheDraft(scope, currentDraft);
    const save = () => {
      draftQueue.current = draftQueue.current.catch(() => {}).then(async () => {
        if (draftBlocked.current.has(scope)) return;
        const response = await fetch("/api/menu-drafts", { method: "PUT", keepalive: JSON.stringify(currentDraft).length < 50000, headers: { "content-type": "application/json" }, body: JSON.stringify({ scope, draft: currentDraft, revision: draftCache.current[scope]?.revision || 0 }) });
        const data = await response.json();
        if (!response.ok) { if (response.status === 409) draftBlocked.current.add(scope); throw new Error(data.error || "草稿暂未同步，本机恢复副本已保留"); }
        draftCache.current[scope].revision = data.revision;
        try { localStorage.setItem("ade-banquet-recovery:" + scope, JSON.stringify(draftCache.current[scope])); } catch { /* ignore */ }
      });
      void draftQueue.current.catch(error => setNotice(error.message));
    };
    const timer = window.setTimeout(save, 600);
    return () => { window.clearTimeout(timer); save(); };
  }, [draftReady, banquetOrderId, currentDraft]);

  const courseText = (course: typeof banquetCourses[number]) => banquetCourseEdits[course.id] || { label: course.label, english: course.english };
  const dishText = (dish: Dish) => banquetDishEdits[dish.id] || { name: dish.name, description: dish.description || dish.flavor || "阿德认真准备的一道菜" };

  useEffect(() => {
    const value = networkImageUrl.trim();
    if (!value) return;
    const timer = window.setTimeout(() => {
      try {
        const parsed = new URL(value);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
        setImagePreview((current) => {
          if (current.startsWith("blob:")) URL.revokeObjectURL(current);
          return `/api/image-preview?url=${encodeURIComponent(parsed.toString())}`;
        });
        setImageCrop(defaultImageCrop);
        setCropMode("");
        setAutoCropPending(true);
      } catch {
        setNetworkPreviewState("error");
        setImagePreview("");
        setAutoCropPending(false);
      }
    }, 420);
    return () => window.clearTimeout(timer);
  }, [networkImageUrl]);

  const dishCatalog: Dish[] = customDishes;
  const featuredRank = useMemo(() => new Map(featuredOrder.map((id, idx) => [id, idx])), [featuredOrder]);
  const orderedFeaturedRecipes = useMemo(
    () => customDishes
      .filter((dish) => dish.active !== false && dish.featured)
      .sort((a, b) => (featuredRank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (featuredRank.get(b.id) ?? Number.MAX_SAFE_INTEGER)),
    [customDishes, featuredRank],
  );
  const recipeLibraryCategories = useMemo(() => {
    const managedNames = managedCategories.map((category) => category.name);
    const managedNameSet = new Set(managedNames);
    const legacyNames = Array.from(new Set(customDishes.map((dish) => dish.category))).filter((name) => !managedNameSet.has(name));
    return [...managedNames, ...legacyNames];
  }, [customDishes, managedCategories]);
  const filteredRecipeLibrary = useMemo(() => {
    const query = recipeLibraryQuery.trim().toLocaleLowerCase("zh-CN");
    return customDishes.filter((dish) => {
      const matchesQuery = !query || [dish.name, dish.category, dish.flavor, dish.slogan, dish.source].some((value) => value?.toLocaleLowerCase("zh-CN").includes(query));
      const matchesCategory = recipeLibraryCategory === "全部分类" || dish.category === recipeLibraryCategory;
      const matchesStatus = recipeLibraryStatus === "全部状态"
        || (recipeLibraryStatus === "正常供应" && dish.active !== false && dish.available !== false && !dish.soldOut)
        || (recipeLibraryStatus === "主厨推荐" && dish.featured)
        || (recipeLibraryStatus === "本期暂停" && dish.available === false)
        || (recipeLibraryStatus === "已售罄" && dish.soldOut)
        || (recipeLibraryStatus === "已归档" && dish.active === false);
      return matchesQuery && matchesCategory && matchesStatus;
    });
  }, [customDishes, recipeLibraryCategory, recipeLibraryQuery, recipeLibraryStatus]);
  const canSortFilteredRecipes = recipeLibraryCategory !== "全部分类" && !recipeLibraryQuery.trim() && recipeLibraryStatus === "全部状态";
  const sortableActiveRecipes = canSortFilteredRecipes ? filteredRecipeLibrary.filter((dish) => dish.active !== false) : [];
  const selectedRecipeIdSet = useMemo(() => new Set(selectedRecipeIds), [selectedRecipeIds]);
  const allFilteredRecipesSelected = filteredRecipeLibrary.length > 0 && filteredRecipeLibrary.every((dish) => selectedRecipeIdSet.has(dish.id));
  const activeRecipeCount = customDishes.filter((dish) => dish.active !== false && dish.available !== false && !dish.soldOut).length;
  const featuredRecipeCount = customDishes.filter((dish) => dish.featured).length;
  const activeOrders = useMemo(() => orders.filter(isActiveKitchenOrder), [orders]);
  const archivedOrders = useMemo(() => orders.filter(isArchivedOrder), [orders]);
  const pendingArchiveOrders = useMemo(() => orders.filter((order) => order.status === "done" && !isArchivedOrder(order)), [orders]);
  const activeBanquetTemplate = banquetTemplates.find((template) => template.id === banquetTemplate) || banquetTemplates[0];
  const selectedBanquetOrder = activeOrders.find((order) => order.id === banquetOrderId);
  const completedOrders = useMemo(() => orders.filter((order) => order.status === "done"), [orders]);
  const acceptingOrders = useMemo(() => activeOrders.filter((order) => order.status === "new"), [activeOrders]);
  const shoppingOrders = useMemo(() => activeOrders.filter((order) => order.status === "confirmed" || order.status === "shopping"), [activeOrders]);
  const productionOrders = useMemo(() => activeOrders.filter((order) => order.status === "shopping" || order.status === "preparing"), [activeOrders]);
  const servingReadyOrders = useMemo(() => activeOrders.filter((order) => order.status === "preparing"), [activeOrders]);
  const servingOrders = useMemo(() => [...servingReadyOrders, ...pendingArchiveOrders], [pendingArchiveOrders, servingReadyOrders]);
  const recentDoneOrders = useMemo(() => archivedOrders.filter((order) => order.status === "done").slice(0, 8), [archivedOrders]);
  const kitchenHistoryStats = useMemo(() => {
    const doneArchived = archivedOrders.filter((order) => order.status === "done");
    const totalDinners = doneArchived.length;
    const totalGuests = doneArchived.reduce((sum, order) => sum + (order.guestCount || 0), 0);
    const dishCounts = new Map<string, { name: string; count: number }>();
    doneArchived.forEach((order) => {
      const snapshots = parseDishSnapshot(order);
      parseItems(order).forEach((item) => {
        const name = snapshots.find((s) => s.dishId === item.dishId)?.name || dishCatalog.find((d) => d.id === item.dishId)?.name || "";
        if (!name) return;
        const prev = dishCounts.get(name);
        dishCounts.set(name, { name, count: (prev?.count || 0) + Math.max(1, item.quantity || 1) });
      });
    });
    const topDishes = Array.from(dishCounts.values()).sort((a, b) => b.count - a.count).slice(0, 5);
    return { totalDinners, totalGuests, topDishes };
  }, [archivedOrders, dishCatalog]);
  const cookingOrders = useMemo(() => [...activeOrders].sort((left, right) => left.mealDate.localeCompare(right.mealDate) || left.createdAt.localeCompare(right.createdAt)), [activeOrders]);
  const cookingRecipeCount = new Set(activeOrders.flatMap((order) => productionItemsForOrder(order, dishCatalog).map((item) => item.dishId))).size;
  const cookingGuestCount = activeOrders.reduce((sum, order) => sum + order.guestCount, 0);
  const nextMealDate = cookingOrders[0]?.mealDate || "暂无饭局";
  const shoppingScopeOrders = useMemo(() => {
    if (shoppingScope.startsWith("order:")) return activeOrders.filter((order) => order.id === shoppingScope.slice(6));
    if (shoppingScope.startsWith("date:")) return activeOrders.filter((order) => order.mealDate === shoppingScope.slice(5));
    return activeOrders;
  }, [activeOrders, shoppingScope]);

  const courseForDish = courseForRecipe;

  const banquetDishes = banquetItems.map(item => ({ ...item, dish: item.snapshot || dishCatalog.find(dish => dish.id === item.dishId) })).filter((item): item is BanquetItem & { dish: Dish } => Boolean(item.dish));

  const applyChefSharedSnapshot = (shared: SharedDinner, syncInviteId?: string) => {
    if (syncInviteId) {
      setInvites((current) => current.map((item) => item.id === syncInviteId ? {
        ...item,
        sharedSummary: {
          guests: shared.guests,
          selections: shared.selections,
          aggregate: shared.aggregate,
          orderToken: shared.orderToken,
        },
      } : item));
    }
  };

  const chefAdjustSharedDish = async (inviteToken: string, dishId: string, nextQuantity: number, syncInviteId?: string) => {
    if (chefSharedBusy || submitting) return;
    setChefSharedBusy(true);
    try {
      const response = await fetch(`/api/invites/${inviteToken}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "chef-set-dish-total", dishId, quantity: Math.max(0, Math.min(20, nextQuantity)) }),
      });
      const data = await response.json().catch(() => ({})) as { shared?: SharedDinner; error?: string };
      if (!response.ok || !data.shared) throw new Error(data.error || "调整菜品失败，请重试");
      applyChefSharedSnapshot(data.shared, syncInviteId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "调整菜品失败，请重试");
    } finally {
      setChefSharedBusy(false);
    }
  };

  const chefRemoveSharedGuestDish = async (inviteToken: string, guestId: string, dishId: string, syncInviteId?: string) => {
    if (chefSharedBusy || submitting) return;
    setChefSharedBusy(true);
    try {
      const response = await fetch(`/api/invites/${inviteToken}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "chef-set-guest-selection", guestId, dishId, quantity: 0 }),
      });
      const data = await response.json().catch(() => ({})) as { shared?: SharedDinner; error?: string };
      if (!response.ok || !data.shared) throw new Error(data.error || "移除菜品失败，请重试");
      applyChefSharedSnapshot(data.shared, syncInviteId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "移除菜品失败，请重试");
    } finally {
      setChefSharedBusy(false);
    }
  };

  const composeFromOrder = (orderId: string) => {
    if (!draftReady) { setNotice("菜单草稿正在恢复，请稍候"); return; }
    cacheDraft(banquetOrderId || "free", currentDraft);
    setBanquetOrderId(orderId);
    setChefView("banquet");
    const saved = draftCache.current[orderId || "free"]?.draft;
    if (saved) { restoreDraft(saved); return; }
    const order = activeOrders.find((item) => item.id === orderId);
    if (!order) {
      setBanquetItems([]);
      setBanquetGuestCount(0);
      setBanquetShowDescriptions(true);
      setBanquetTitle(activeBanquetTemplate.defaultTitle);
      setBanquetTemplateName(activeBanquetTemplate.name);
      setBanquetDate(kitchenDate());
      setBanquetMessage(activeBanquetTemplate.defaultMessage);
      setBanquetSubtitle(activeBanquetTemplate.subtitle);
      setBanquetOccasion(activeBanquetTemplate.occasion);
      setBanquetCourseEdits({});
      setBanquetDishEdits({});
      return;
    }
    const published = parsePublishedMenu(order);
    if (published) {
      const items: BanquetItem[] = [];
      const edits: BanquetDraft["dishEdits"] = {};
      published.courses.forEach(course => course.dishes.forEach((dish, index) => {
        const id = "published-" + course.id + "-" + index;
        const snapshot = { ...dish.recipeSnapshot, id, name: dish.name, description: dish.description, category: course.label, flavor: "", emoji: "🍽️", tone: "custom", minutes: dish.recipeSnapshot?.minutes || 0, ingredients: dish.recipeSnapshot?.ingredients || [], steps: dish.recipeSnapshot?.steps || [] } as Dish;
        items.push({ dishId: id, course: course.id, snapshot }); edits[id] = dish;
      }));
      restoreDraft({ ...published, chefCredit: published.chefCredit || "", guestCount: published.guestCount || order.guestCount, items, courseEdits: Object.fromEntries(published.courses.map(course => [course.id, { label: course.label, english: course.english }])), dishEdits: edits });
      return;
    }
    setBanquetShowDescriptions(true);
    const uniqueIds = Array.from(new Set(parseItems(order).map((item) => item.dishId)));
    setBanquetItems(sortBanquetItemsByCourse(uniqueIds.map((dishId) => ({ dishId, course: courseForDish(dishCatalog.find((dish) => dish.id === dishId)), snapshot: dishCatalog.find((dish) => dish.id === dishId) }))));
    setBanquetTitle(`${order.customerName}的${activeBanquetTemplate.name}`);
    setBanquetTemplateName(activeBanquetTemplate.name);
    setBanquetDate(order.mealDate);
    setBanquetMessage(order.note ? `今日心意：${order.note}` : `为 ${order.guestCount} 位朋友认真准备的一桌饭`);
    setBanquetGuestCount(order.guestCount);
    setBanquetSubtitle(activeBanquetTemplate.subtitle);
    setBanquetOccasion(activeBanquetTemplate.occasion);
    setBanquetCourseEdits({});
    setBanquetDishEdits({});
    setNotice(`已把 ${uniqueIds.length} 道菜自动排入宴席菜单`);
  };

  const startFreeBanquet = () => {
    composeFromOrder("");
    setNotice("已打开自由菜单，上次编辑内容会继续保留");
  };

  const selectBanquetTemplate = (template: typeof banquetTemplates[number]) => {
    const prev = activeBanquetTemplate;
    const prevDefaultFont = defaultFontForTemplate(prev.id, menuFonts);
    setBanquetTemplate(template.id);
    if (!banquetFontId || banquetFontId === prevDefaultFont) {
      selectBanquetFont(defaultFontForTemplate(template.id, menuFonts));
    }
    if (!banquetTemplateName.trim() || banquetTemplateName === prev.name) setBanquetTemplateName(template.name);
    if (!banquetTitle.trim() || banquetTitle === prev.defaultTitle) setBanquetTitle(template.defaultTitle);
    if (!banquetMessage.trim() || banquetMessage === prev.defaultMessage) setBanquetMessage(template.defaultMessage);
    if (!banquetSubtitle.trim() || banquetSubtitle === prev.subtitle) setBanquetSubtitle(template.subtitle);
    if (!banquetOccasion.trim() || banquetOccasion === prev.occasion) setBanquetOccasion(template.occasion);
  };

  const addBanquetDish = () => {
    if (!banquetDishId) return;
    if (banquetItems.some((item) => item.dishId === banquetDishId)) {
      setNotice("这道菜已经在宴席菜单中了");
      return;
    }
    const dish = dishCatalog.find((item) => item.id === banquetDishId);
    setBanquetItems((current) => sortBanquetItemsByCourse([...current, { dishId: banquetDishId, course: courseForDish(dish), snapshot: dish }]));
    setBanquetDishId("");
  };
  const generateTemporaryDishDescription = async () => {
    const name = temporaryDishName.trim();
    if (!name) { setNotice("先写下菜名，再让千问介绍这道菜"); return; }
    setTemporaryDishGenerating(true);
    try {
      const response = await fetch("/api/recipe-copy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ field: "description", name, flavor: "", ingredients: [], steps: [], preferences: recipePreferences }),
      });
      const data = await response.json() as { description?: string; error?: string };
      if (!response.ok || !data.description) throw new Error(data.error || "千问没有返回菜品介绍");
      setTemporaryDishDescription(data.description);
      setNotice(`已生成菜品介绍（${Array.from(data.description).length} 字），可以继续修改`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "菜品介绍生成失败，请稍后重试");
    } finally {
      setTemporaryDishGenerating(false);
    }
  };

  const addTemporaryBanquetDish = () => {
    const name = temporaryDishName.trim();
    const description = temporaryDishDescription.trim();
    if (!name) { setNotice("请先填写临时菜的菜名"); return; }
    if (!description) { setNotice("请填写介绍，或先让千问生成一段介绍"); return; }
    const id = `temporary-${window.crypto.randomUUID()}`;
    const snapshot: Dish = { id, name, category: "主厨热菜", description, flavor: "", minutes: 0, emoji: "🍽️", tone: "custom", ingredients: [], steps: [] };
    setBanquetItems((current) => sortBanquetItemsByCourse([...current, { dishId: id, course: "main", snapshot }]));
    setBanquetDishEdits((current) => ({ ...current, [id]: { name, description } }));
    setTemporaryDishName("");
    setTemporaryDishDescription("");
    setNotice(`已把“${name}”临时加入宴席菜单，不会写入菜谱库`);
  };

  const updateBanquetCourse = (dishId: string, course: BanquetCourse) => {
    setBanquetItems((current) => sortBanquetItemsByCourse(current.map((item) => item.dishId === dishId ? { ...item, course } : item)));
    const courseLabel = banquetCourses.find((item) => item.id === course)?.label || "新栏目";
    setNotice(`已移入${courseLabel}，整桌顺序也替你排好了`);
  };

  const moveBanquetDish = (dishId: string, direction: -1 | 1) => {
    setBanquetItems((current) => {
      const item = current.find((candidate) => candidate.dishId === dishId);
      if (!item) return current;
      const courseDishIds = current.filter((candidate) => candidate.course === item.course).map((candidate) => candidate.dishId);
      const courseIndex = courseDishIds.indexOf(dishId);
      const targetDishId = courseDishIds[courseIndex + direction];
      if (!targetDishId) return current;
      const index = current.findIndex((candidate) => candidate.dishId === dishId);
      const target = current.findIndex((candidate) => candidate.dishId === targetDishId);
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return sortBanquetItemsByCourse(next);
    });
  };

  const publishBanquetMenu = async () => {
    if (!selectedBanquetOrder) return setNotice("请先选择要接收菜单的朋友订单");
    if (!banquetDishes.length) return setNotice("请先把菜品排入正式菜单");
    setMenuPublishing(true);
    try {
      const publishedMenu: PublishedMenu = {
        title: banquetTitle || activeBanquetTemplate.defaultTitle,
        date: banquetDate,
        time: banquetTime,
        message: banquetMessage || activeBanquetTemplate.defaultMessage,
        template: banquetTemplate,
        fontId: banquetFontId,
        showDescriptions: banquetShowDescriptions,
        textScale: banquetTextScale,
        templateName: banquetTemplateName || activeBanquetTemplate.name,
        subtitle: banquetSubtitle || activeBanquetTemplate.subtitle,
        occasion: banquetOccasion || activeBanquetTemplate.occasion,
        guestCount: banquetGuestCount > 0 ? banquetGuestCount : selectedBanquetOrder.guestCount,
        chefCredit: banquetChefCredit,
        courses: banquetCourses.map((course) => ({
          id: course.id,
          ...courseText(course),
          dishes: banquetDishes.filter((item) => item.course === course.id).map(({ dish }) => ({
            ...dishText(dish),
            recipeSnapshot: {
              dishId: dish.id,
              name: dish.name,
              baseServings: dish.baseServings || 4,
              ingredients: dish.ingredients || [],
              steps: dish.steps || [],
              minutes: dish.minutes || 0,
              recipeSummary: dish.recipeSummary || "",
              source: dish.source || "",
              difficulty: dish.difficulty || "",
            },
          })),
        })),
      };
      const response = await fetch("/api/orders", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: selectedBanquetOrder.id, action: "publish-menu", publishedMenu }) });
      const data = await response.json() as { order?: Order; error?: string };
      if (!response.ok || !data.order) throw new Error(data.error || "正式菜单推送失败");
      setOrders((current) => current.map((order) => order.id === data.order!.id ? data.order! : order));
      setNotice(`正式菜单已推送给${selectedBanquetOrder.customerName}，进度页会自动出现`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "正式菜单推送失败，请稍后重试");
    } finally {
      setMenuPublishing(false);
    }
  };

  const exportBanquetMenu = async (format: "png" | "jpeg" | "pdf") => {
    if (!banquetItems.length) {
      setNotice("请先从订单或菜谱库中加入菜品");
      return;
    }
    const node = banquetPreviewRef.current;
    if (!node) return setNotice("菜单预览还没有准备好，请稍后再试");
    setMenuExporting(format);
    let restoreArtwork: (() => void) | undefined;
    try {
      await document.fonts.ready;
      restoreArtwork = await prepareMenuArtworkForExport(node);
      const { toJpeg, toPng } = await import("html-to-image");
      const fileTitle = (banquetTitle || activeBanquetTemplate.defaultTitle || "阿德私房菜单").replace(/[\\/:*?"<>|]/g, "-").slice(0, 48);
      const exportWidth = Math.ceil(node.offsetWidth || node.scrollWidth);
      const exportHeight = Math.ceil(node.offsetHeight || node.scrollHeight);
      const imageOptions = {
        cacheBust: true,
        pixelRatio: 2,
        width: exportWidth,
        height: exportHeight,
        style: { margin: "0", transform: "none", boxShadow: "none", borderRadius: "0" },
      };
      if (format === "jpeg") {
        const dataUrl = await toJpeg(node, { ...imageOptions, quality: .94, backgroundColor: "#f4ecdc" });
        const link = document.createElement("a");
        link.download = `${fileTitle}.jpg`;
        link.href = dataUrl;
        link.click();
      } else {
        const dataUrl = await toPng(node, imageOptions);
        if (format === "png") {
          const link = document.createElement("a");
          link.download = `${fileTitle}.png`;
          link.href = dataUrl;
          link.click();
        } else {
          const { jsPDF } = await import("jspdf");
          const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
          const pageWidth = pdf.internal.pageSize.getWidth();
          const pageHeight = pdf.internal.pageSize.getHeight();
          const imageRatio = node.scrollWidth / node.scrollHeight;
          let imageWidth = pageWidth;
          let imageHeight = imageWidth / imageRatio;
          if (imageHeight > pageHeight) {
            imageHeight = pageHeight;
            imageWidth = imageHeight * imageRatio;
          }
          pdf.addImage(dataUrl, "PNG", (pageWidth - imageWidth) / 2, (pageHeight - imageHeight) / 2, imageWidth, imageHeight, undefined, "FAST");
          pdf.save(`${fileTitle}.pdf`);
        }
      }
      setNotice(`菜单已导出为 ${format === "jpeg" ? "JPG" : format.toUpperCase()}`);
    } catch (error) {
      setNotice(error instanceof Error ? `菜单导出失败：${error.message}` : "菜单导出失败，请稍后再试");
    } finally {
      restoreArtwork?.();
      setMenuExporting(null);
    }
  };

  const loadOrders = async (silent = false) => {
    if (!silent) setLoadingOrders(true);
    try {
      const response = await fetch("/api/orders", { cache: "no-store", headers: ordersEtagRef.current ? { "if-none-match": ordersEtagRef.current } : {} });
      if (response.status === 304) return;
      const data = await response.json() as { orders?: Order[]; error?: string };
      if (!response.ok) throw new Error(data.error || "订单加载失败");
      const nextOrders = data.orders || [];
      ordersEtagRef.current = response.headers.get("etag") || "";
      setOrders(nextOrders);

    } catch (error) {
      setNotice(error instanceof Error ? error.message : "订单加载失败");
    } finally {
      if (!silent) setLoadingOrders(false);
    }
  };

  const loadShoppingChecks = async () => {
    try {
      const response = await fetch("/api/shopping", { cache: "no-store" });
      const data = await response.json() as { checks?: Record<string, boolean> };
      if (response.ok) setShoppingChecks(data.checks || {});
    } catch { /* 主清单仍然可以正常使用 */ }
  };

  const loadDishes = async () => {
    try {
      const response = await fetch("/api/dishes", {
        cache: "no-store",
        headers: dishesEtagRef.current ? { "if-none-match": dishesEtagRef.current } : {},
      });
      if (response.status === 304) return;
      const data = await response.json() as { dishes?: ManagedDish[]; featuredOrder?: string[]; error?: string };
      if (!response.ok) throw new Error(data.error || "菜单加载失败");
      dishesEtagRef.current = response.headers.get("etag") || "";
      setCustomDishes(data.dishes || []);
      if (Array.isArray(data.featuredOrder)) setFeaturedOrder(data.featuredOrder);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "菜单加载失败");
    }
  };

  const reorderFeaturedDish = async (dishId: string, action: "top" | "up" | "down") => {
    if (featuredOrderSaving) return;
    const ids = orderedFeaturedRecipes.map((dish) => dish.id);
    const index = ids.indexOf(dishId);
    if (index < 0) return;
    const targetIndex = action === "top" ? 0 : action === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= ids.length || targetIndex === index) return;
    const nextIds = [...ids];
    const [moved] = nextIds.splice(index, 1);
    nextIds.splice(targetIndex, 0, moved);
    setFeaturedOrder(nextIds);
    setFeaturedOrderSaving(true);
    try {
      const response = await fetch("/api/dishes", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "reorder-featured", ids: nextIds }),
      });
      const data = await response.json().catch(() => ({})) as { featuredOrder?: string[]; error?: string };
      if (!response.ok) throw new Error(data.error || "推荐排序保存失败");
      dishesEtagRef.current = "";
      if (Array.isArray(data.featuredOrder)) setFeaturedOrder(data.featuredOrder);
      setNotice(action === "top" ? "已置顶为主厨招牌 TOP 1" : "主厨推荐顺序已更新");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "推荐排序保存失败");
      void loadDishes();
    } finally {
      setFeaturedOrderSaving(false);
    }
  };

  const loadCategories = async () => {
    try {
      const response = await fetch("/api/categories", { cache: "no-store" });
      const data = await response.json() as { categories?: MenuCategory[] };
      if (response.ok) setManagedCategories(data.categories || []);
    } catch { /* 分类仍可从菜品中自动生成 */ }
  };

  const loadPantry = async () => {
    try {
      const response = await fetch("/api/pantry", { cache: "no-store" });
      const data = await response.json() as { items?: PantryItem[] };
      if (response.ok) setPantryItems(data.items || []);
    } catch { /* 不影响原始采购清单 */ }
  };

  const loadInvites = async () => {
    try {
      const response = await fetch("/api/invites", { cache: "no-store" });
      const data = await response.json() as { invites?: DinnerInvite[]; journals?: DinnerJournal[] };
      if (response.ok) { setInvites(data.invites || []); setJournals(data.journals || []); }
    } catch { /* 不影响订单和菜单管理 */ }
  };

  const exportAllData = async () => {
    try {
      setNotice("正在整理菜谱、饭局和照片…");
      const response = await fetch("/api/admin/export", { cache: "no-store" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(data.error || "数据导出失败");
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `ade-kitchen-export-${kitchenDate()}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      setNotice("全部数据已导出，压缩包已开始下载");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "数据导出失败，请稍后重试");
    }
  };

  const importAllData = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!window.confirm("导入后会整体替换当前菜谱、饭局、邀请、库存和照片。当前会话密钥会保留，确定继续吗？")) return;
    setDataImporting(true);
    try {
      const chunkSize = 2 * 1024 * 1024;
      const uploadId = createClientRowId();
      let response: Response;
      if (file.size <= chunkSize) {
        const form = new FormData();
        form.set("file", file);
        response = await fetch("/api/admin/import", { method: "POST", body: form });
      } else {
        const totalChunks = Math.ceil(file.size / chunkSize);
        for (let index = 0; index < totalChunks; index += 1) {
          const start = index * chunkSize;
          const chunk = file.slice(start, Math.min(file.size, start + chunkSize));
          response = await fetch("/api/admin/import", {
            method: "POST",
            headers: {
              "content-type": "application/octet-stream",
              "x-import-upload-id": uploadId,
              "x-import-chunk-index": String(index),
              "x-import-total-chunks": String(totalChunks),
              "x-import-total-bytes": String(file.size),
            },
            body: chunk,
          });
          const chunkData = await response.json().catch(() => ({})) as { error?: string };
          if (!response.ok) throw new Error(chunkData.error || `备份上传失败（第 ${index + 1}/${totalChunks} 段）`);
          setNotice(`正在上传备份…${index + 1}/${totalChunks}`);
        }
        response = await fetch("/api/admin/import", {
          method: "POST",
          headers: { "x-import-upload-id": uploadId, "x-import-finalize": "1" },
        });
      }
      const data = await response.json().catch(() => ({})) as { result?: { dishes?: number; orders?: number; images?: number }; error?: string };
      if (!response.ok) throw new Error(data.error || "数据导入失败");
      await Promise.all([loadOrders(), loadDishes(), loadShoppingChecks(), loadCategories(), loadPantry(), loadInvites(), loadRecipePreferences()]);
      setNotice(`导入完成：${data.result?.dishes || 0} 道菜、${data.result?.orders || 0} 场饭局、${data.result?.images || 0} 个文件已恢复`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "数据导入失败，原数据已保留");
    } finally {
      setDataImporting(false);
    }
  };

  const loadRecipePreferences = async () => {
    try {
      const response = await fetch("/api/recipe-preferences", { cache: "no-store" });
      const data = await response.json() as { preferences?: string };
      if (response.ok) setRecipePreferences(data.preferences || "");
    } catch { /* 仍可使用默认识别 */ }
  };

  const loadKitchenStatus = async () => {
    try {
      const response = await fetch("/api/kitchen-status", { cache: "no-store" });
      const data = await response.json() as { open?: boolean };
      if (response.ok && typeof data.open === "boolean") setKitchenOpen(data.open);
    } catch { /* 默认保持营业，不阻塞菜单浏览 */ }
  };

  const toggleKitchenStatus = async () => {
    const nextOpen = !kitchenOpen;
    setKitchenStatusSaving(true);
    try {
      const response = await fetch("/api/kitchen-status", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ open: nextOpen }) });
      const data = await response.json() as { open?: boolean; error?: string };
      if (!response.ok || typeof data.open !== "boolean") throw new Error(data.error || "营业状态保存失败");
      setKitchenOpen(data.open);
      setNotice(data.open ? "绿灯已亮，朋友端显示厨房今日营业" : "红灯已亮，朋友端显示厨房今天休息");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "营业状态保存失败");
    } finally {
      setKitchenStatusSaving(false);
    }
  };

  useEffect(() => {
    let timer = 0;
    const syncVisibleOrders = () => {
      if (document.visibilityState === "visible") void loadOrders(true);
    };
    const bootstrap = window.setTimeout(() => {
      loadKitchenStatus();
      loadOrders(); loadDishes(); loadShoppingChecks(); loadCategories(); loadPantry(); loadInvites(); loadRecipePreferences();
      timer = window.setInterval(syncVisibleOrders, 45000);
      document.addEventListener("visibilitychange", syncVisibleOrders);
    }, 0);
    return () => {
      window.clearTimeout(bootstrap);
      if (timer) window.clearInterval(timer);
      document.removeEventListener("visibilitychange", syncVisibleOrders);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!Object.keys(dishTimers).length) return;
    const timer = window.setInterval(() => setTimerNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [dishTimers]);

  useEffect(() => () => {
    recipeScreenshotUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    recipeScreenshotUrlsRef.current = [];
  }, []);

  const shoppingList = useMemo(() => {
    const totals = new Map<string, { itemKey: string; dishName: string; name: string; amount: number; unit: string; type: string; location: string; stockUsed: number; demand: string[] }>();
    shoppingScopeOrders.forEach((order) => {
      productionItemsForOrder(order, dishCatalog).forEach((item) => {
        const snapshot = item.snapshot;
        const dish = item.dish;
        const dishName = snapshot?.name || dish?.name || "历史菜品";
        const ingredients = snapshot?.ingredients || dish?.ingredients || [];
        // 采购永远按每道菜的原始配方分量显示，不按人数或点菜数量换算。
        ingredients.forEach((ingredient) => {
          const name = normalizedIngredientName(ingredient.name);
          const normalized = normalizeIngredientAmount(ingredient.amount, ingredient.unit);
          const key = `${item.dishId || dishName}::${name}::${normalized.unit}`;
          const current = totals.get(key);
          totals.set(key, {
            itemKey: key,
            demand: [...(current?.demand || []), JSON.stringify([order.id, order.mealDate, normalized.amount])],
            dishName,
            ...ingredient,
            name,
            amount: (current?.amount || 0) + normalized.amount,
            unit: normalized.unit,
            location: shoppingLocation(ingredient.type),
            stockUsed: 0,
          });
        });
      });
    });
    const remainingStock = new Map<string, number>();
    pantryItems.forEach((pantry) => {
      const key = `${normalizedIngredientName(pantry.name)}::${pantry.unit}`;
      remainingStock.set(key, (remainingStock.get(key) || 0) + pantry.amount);
    });
    return Array.from(totals.values()).map((item) => {
      const stockKey = `${item.name}::${item.unit}`;
      const stocked = remainingStock.get(stockKey) || 0;
      const stockUsed = Math.min(item.amount, stocked);
      remainingStock.set(stockKey, Math.max(0, stocked - stockUsed));
      return { ...item, itemKey: procurementKey(item.itemKey, item.demand, item.amount, stockUsed), stockUsed, amount: Math.max(0, item.amount - stockUsed) };
    }).filter((item) => item.amount > 0.01).sort((a, b) => a.location.localeCompare(b.location, "zh-CN") || a.type.localeCompare(b.type, "zh-CN"));
  }, [shoppingScopeOrders, dishCatalog, pantryItems]);

  const prepList = useMemo(() => {
    const merged = new Map<string, { key: string; name: string; amount: number; unit: string; type: string; action: string; dishes: Set<string> }>();
    productionOrders.forEach((order) => {
      productionItemsForOrder(order, dishCatalog).forEach((item) => {
        const snapshot = item.snapshot;
        const dish = item.dish;
        const dishName = snapshot?.name || dish?.name || "历史菜品";
        const ingredients = snapshot?.ingredients?.length ? snapshot.ingredients : dish?.ingredients || [];
        // 制作台永远沿用菜谱原始分量；订单人数和点菜数量都不参与用料换算。
        ingredients.forEach((ingredient) => {
          const name = normalizedIngredientName(ingredient.name);
          const normalized = normalizeIngredientAmount(ingredient.amount, ingredient.unit);
          const key = `${name}-${normalized.unit}`;
          const current = merged.get(key) || { key, name, amount: 0, unit: normalized.unit, type: ingredient.type, action: prepActionForIngredient(ingredient.type, name), dishes: new Set<string>() };
          current.amount += normalized.amount;
          current.dishes.add(dishName);
          merged.set(key, current);
        });
      });
    });
    return Array.from(merged.values()).map((item) => ({ ...item, dishes: Array.from(item.dishes) })).sort((left, right) => left.type.localeCompare(right.type, "zh-CN") || left.name.localeCompare(right.name, "zh-CN"));
  }, [productionOrders, dishCatalog]);

  const serviceMinutes = (() => {
    const [hours, minutes] = serviceTime.split(":").map(Number);
    return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : 18 * 60 + 30;
  })();
  const cookingSchedule = useMemo(() => productionOrders.flatMap((order) => {
    const revision = order.publishedMenuUpdatedAt || order.dishesUpdatedAt || "order";
    return productionItemsForOrder(order, dishCatalog).map((item) => {
      const snapshot = item.snapshot;
      const dish = item.dish;
      const minutes = snapshot?.minutes || dish?.minutes || 30;
      return {
        key: `${order.id}:${revision}:${item.dishId}`,
        orderId: order.id,
        dishId: item.dishId,
        name: snapshot?.name || dish?.name || "历史菜品",
        customerName: order.customerName,
        minutes,
        startTime: formatClockMinutes(serviceMinutes - minutes),
      };
    });
  }).sort((left, right) => left.startTime.localeCompare(right.startTime)), [productionOrders, dishCatalog, serviceMinutes]);
  const shoppingDoneCount = shoppingList.filter((item) => shoppingChecks[item.itemKey]).length;

  const startDishTimer = (key: string, minutes: number) => setDishTimers((current) => ({ ...current, [key]: Date.now() + minutes * 60 * 1000 }));
  const stopDishTimer = (key: string) => setDishTimers((current) => {
    const next = { ...current };
    delete next[key];
    return next;
  });

  const setShoppingChecked = async (itemKey: string, checked: boolean) => {
    const previous = Boolean(shoppingChecks[itemKey]);
    setShoppingChecks((current) => ({ ...current, [itemKey]: checked }));
    const request = async () => {
      const response = await fetch("/api/shopping", { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ itemKey, checked }) });
      if (!response.ok) throw new Error();
    };
    const previousRequest = shoppingRequestChainsRef.current[itemKey] || Promise.resolve();
    const currentRequest = previousRequest.then(request);
    shoppingRequestChainsRef.current[itemKey] = currentRequest;
    try {
      await currentRequest;
    } catch {
      // 只有这次操作仍是当前值时才回滚，避免较早的失败覆盖用户刚刚的新选择。
      setShoppingChecks((current) => current[itemKey] === checked ? { ...current, [itemKey]: previous } : current);
      setNotice("采购状态保存失败，已恢复原状态，请再试一次");
    } finally {
      if (shoppingRequestChainsRef.current[itemKey] === currentRequest) delete shoppingRequestChainsRef.current[itemKey];
    }
  };

  const resetShoppingChecks = async () => {
    const response = await fetch("/api/shopping", { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ reset: true }) });
    if (response.ok) {
      setShoppingChecks({});
      setNotice("采购清单已重新开始");
    } else {
      setNotice("采购清单重置失败");
    }
  };

  const shoppingText = () => {
    const lines = ["阿德小厨房 · 采购清单"];
    ["菜市场 / 生鲜区", "调味品区", "超市其他区"].forEach((location) => {
      const items = shoppingList.filter((item) => item.location === location);
      if (!items.length) return;
      const byDish = new Map<string, typeof items>();
      items.forEach((item) => byDish.set(item.dishName, [...(byDish.get(item.dishName) || []), item]));
      lines.push(`\n【${location}】`);
      byDish.forEach((dishItems, dishName) => lines.push(`  · ${dishName}`, ...dishItems.map((item) => `    ${shoppingChecks[item.itemKey] ? "✓" : "□"} ${item.name} ${formatAmount(item.amount, item.unit)}`)));
    });
    if (pantryItems.length) lines.push(`\n家中库存已自动抵扣 ${pantryItems.length} 项。`);
    return lines.join("\n");
  };

  const shareShoppingList = async () => {
    const text = shoppingText();
    const canShare = typeof navigator.share === "function";
    try {
      if (canShare) await navigator.share({ title: "阿德小厨房采购清单", text });
      else await navigator.clipboard.writeText(text);
      setNotice(canShare ? "采购清单已打开分享" : "采购清单已复制，可粘贴到微信或备忘录");
    } catch (error) {
      if ((error as Error).name !== "AbortError") setNotice("复制失败，请稍后重试");
    }
  };

  const submitPantryItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const response = await fetch("/api/pantry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(form)) });
    const data = await response.json() as { item?: PantryItem; error?: string };
    if (!response.ok || !data.item) return setNotice(data.error || "库存保存失败");
    setPantryItems((current) => [...current, data.item!]);
    formElement.reset();
    setNotice(`已记住家里有${data.item.name}`);
  };

  const deletePantryItem = async (item: PantryItem) => {
    const response = await fetch(`/api/pantry?id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
    if (!response.ok) return setNotice("库存删除失败");
    setPantryItems((current) => current.filter((candidate) => candidate.id !== item.id));
  };

  const openPantryEdit = (item: PantryItem, action: "set" | "consume") => {
    setPantryEditDraft({
      id: item.id,
      action,
      amount: action === "consume" ? "" : String(item.amount),
    });
  };

  const submitPantryEdit = async (item: PantryItem) => {
    if (!pantryEditDraft || pantryEditDraft.id !== item.id || pantrySaving) return;
    const action = pantryEditDraft.action;
    const amount = Number(pantryEditDraft.amount);
    if (!Number.isFinite(amount) || amount < 0 || (action === "consume" && amount <= 0)) return setNotice("请输入有效数量");
    setPantrySaving(true);
    try {
      const response = await fetch("/api/pantry", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: item.id, amount, unit: item.unit, action }) });
      const data = await response.json() as { item?: PantryItem; error?: string };
      if (!response.ok || !data.item) return setNotice(data.error || "库存更新失败");
      setPantryItems((current) => current.map((candidate) => candidate.id === item.id ? data.item! : candidate));
      setPantryEditDraft(null);
      setNotice(action === "consume" ? `已登记 ${item.name} 的实际消耗` : `已更新 ${item.name} 的库存`);
    } finally {
      setPantrySaving(false);
    }
  };

  const reuseOrderIntoBanquet = (order: Order) => {
    if (!draftReady) { setNotice("菜单草稿正在恢复，请稍候"); return; }
    cacheDraft(banquetOrderId || "free", currentDraft);
    const snapshots = parseDishSnapshot(order);
    const reusedItems: BanquetItem[] = parseItems(order).flatMap((item): BanquetItem[] => {
      const existingDish = dishCatalog.find((d) => d.id === item.dishId);
      const snap = snapshots.find((s) => s.dishId === item.dishId);
      if (existingDish) return [{ dishId: existingDish.id, course: courseForDish(existingDish) }];
      if (snap) {
        return [{
          dishId: item.dishId,
          course: "main",
          snapshot: {
            id: item.dishId,
            name: snap.name,
            category: "主厨热菜",
            description: snap.recipeSummary || "阿德认真准备的一道菜",
            flavor: "家常风味",
            minutes: snap.minutes || 30,
            baseServings: snap.baseServings || 4,
            ingredients: (snap.ingredients || []).map((ing) => ({
              name: ing.name,
              amount: ing.amount,
              unit: ing.unit,
              type: (["生鲜", "蔬菜", "调料", "其他"].includes(ing.type) ? ing.type : "其他") as Ingredient["type"],
            })),
            steps: snap.steps || [],
            emoji: "🍽️",
            tone: "custom",
          },
        }];
      }
      return [];
    });
    setBanquetOrderId("");
    setBanquetItems(sortBanquetItemsByCourse(reusedItems));
    setBanquetTitle(`${order.customerName}同款家宴`);
    setBanquetDate(kitchenDate());
    setBanquetGuestCount(order.guestCount || 2);
    setBanquetCourseEdits({});
    setBanquetDishEdits({});
    setChefView("banquet");
    setNotice(`已复用“${order.customerName}”饭局的 ${reusedItems.length} 道菜，可直接编排新菜单`);
  };

  const addCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const response = await fetch("/api/categories", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: form.get("name"), emoji: form.get("emoji") }) });
    const data = await response.json() as { category?: MenuCategory; error?: string };
    if (!response.ok || !data.category) return setNotice(data.error || "分类添加失败");
    setManagedCategories((current) => current.some((item) => item.id === data.category!.id) ? current : [...current, data.category!]);
    formElement.reset();
  };

  const renameCategory = async (category: MenuCategory) => {
    const value = window.prompt(`把“${category.name}”改成：`, category.name);
    if (!value?.trim()) return;
    const response = await fetch("/api/categories", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: category.id, name: value.trim() }) });
    const data = await response.json() as { categories?: MenuCategory[]; error?: string };
    if (!response.ok) return setNotice(data.error || "分类更新失败");
    setManagedCategories(data.categories || []);
    await loadDishes();
    setNotice(`“${category.name}”已改名为“${value.trim()}”`);
  };

  const deleteCategory = async (category: MenuCategory) => {
    const dishCount = customDishes.filter((dish) => dish.category === category.name).length;
    const message = dishCount > 0
      ? `确定删除“${category.name}”吗？其中 ${dishCount} 道菜会全部移到“未分类”，菜谱本身不会删除。`
      : `确定删除空分类“${category.name}”吗？`;
    if (!window.confirm(message)) return;
    const response = await fetch(`/api/categories?id=${encodeURIComponent(category.id)}`, { method: "DELETE" });
    const data = await response.json() as { categories?: MenuCategory[]; movedCount?: number; error?: string };
    if (!response.ok) return setNotice(data.error || "分类删除失败");
    setManagedCategories(data.categories || []);
    if (recipeLibraryCategory === category.name) setRecipeLibraryCategory("未分类");
    if (bulkCategoryTarget === category.name) setBulkCategoryTarget("");
    await loadDishes();
    setNotice(dishCount > 0 ? `已删除“${category.name}”，${data.movedCount || dishCount} 道菜已移到“未分类”` : `已删除空分类“${category.name}”`);
  };

  const moveCategory = async (category: MenuCategory, direction: -1 | 1) => {
    const response = await fetch("/api/categories", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: category.id, direction }) });
    const data = await response.json() as { categories?: MenuCategory[] };
    if (response.ok) setManagedCategories(data.categories || []);
  };

  const moveDish = async (dish: ManagedDish, move: "up" | "down" | "top" | "bottom") => {
    try {
      const response = await fetch("/api/dishes", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: dish.id, move }) });
      const data = await response.json() as { dish?: ManagedDish; error?: string };
      if (!response.ok) throw new Error(data.error || "菜品排序失败");
      await loadDishes();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "菜品排序失败");
    }
  };

  const updateCategoryEmoji = async (category: MenuCategory, value: string) => {
    const emoji = value.trim().slice(0, 16);
    if (emoji === (category.emoji || "")) return;
    const response = await fetch("/api/categories", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: category.id, emoji }) });
    const data = await response.json() as { categories?: MenuCategory[]; error?: string };
    if (!response.ok) return setNotice(data.error || "分类图标保存失败");
    setManagedCategories(data.categories || []);
    setNotice(emoji ? `“${category.name}”的图标已改为 ${emoji}` : `已恢复“${category.name}”的默认图标`);
  };

  const toggleRecipeSelection = (dishId: string) => {
    setSelectedRecipeIds((current) => current.includes(dishId) ? current.filter((id) => id !== dishId) : [...current, dishId]);
  };

  const toggleAllFilteredRecipes = () => {
    const visibleIds = filteredRecipeLibrary.map((dish) => dish.id);
    setSelectedRecipeIds((current) => allFilteredRecipesSelected
      ? current.filter((id) => !visibleIds.includes(id))
      : Array.from(new Set([...current, ...visibleIds])));
  };

  const moveSelectedRecipesToCategory = async () => {
    if (!selectedRecipeIds.length) return setNotice("请先勾选要整理的菜谱");
    if (!bulkCategoryTarget) return setNotice("请选择要加入的大类");
    setBulkCategorySaving(true);
    try {
      const response = await fetch("/api/dishes", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids: selectedRecipeIds, category: bulkCategoryTarget }),
      });
      const data = await response.json() as { updated?: number; error?: string };
      if (!response.ok) throw new Error(data.error || "批量分类失败");
      await loadDishes();
      setNotice(`已把 ${data.updated || selectedRecipeIds.length} 道菜加入“${bulkCategoryTarget}”`);
      setSelectedRecipeIds([]);
      setBulkCategoryTarget("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "批量分类失败");
    } finally {
      setBulkCategorySaving(false);
    }
  };

  const updateOrderStatus = (id: string, status: Order["status"]) => {
    const order = orders.find((item) => item.id === id);
    if (!order || !statusUpdateActionLabel[status]) return;
    setStatusUpdateDraft({ orderId: id, status, note: statusUpdateNotes[status] || "" });
  };

  const submitOrderStatusUpdate = async () => {
    if (!statusUpdateDraft || statusUpdating) return;
    const { orderId: id, status, note } = statusUpdateDraft;
    let sent = false;
    setStatusUpdating(true);
    try {
      const progressNote = note.trim() || statusUpdateNotes[status] || "";
      const response = await fetch("/api/orders", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, action: "update-status", status, progressNote }),
      });
      const data = await response.json() as { order?: Order; error?: string };
      if (!response.ok || !data.order) throw new Error(data.error || "更新失败");
      setOrders((current) => current.map((order) => order.id === id ? data.order! : order));
      if (status === "done" || status === "cancelled") setBanquetOrderId((current) => current === id ? "" : current);
      if (status === "done") setNotice("开饭强提醒已发出；饭局会保留在“待确认归档”中");
      else if (status === "cancelled") setNotice("取消通知已发出，订单已归档");
      else setNotice(statusUpdateSuccessNotice[status] || "进度已更新，朋友端会弹窗提醒");
      sent = true;
    } catch {
      setNotice("状态更新失败，请稍后重试");
    } finally {
      setStatusUpdating(false);
      if (sent) setStatusUpdateDraft(null);
    }
  };

  const archiveOrder = async (order: Order) => {
    if (order.status !== "done" || isArchivedOrder(order)) return;
    if (!window.confirm(`确认归档“${order.customerName}”的这顿饭吗？归档后，对方下次打开链接会重新进入点菜首页。`)) return;
    setOrderArchiving(order.id);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: order.id, action: "archive-order" }),
      });
      const data = await response.json() as { order?: Order; error?: string };
      if (!response.ok || !data.order) throw new Error(data.error || "归档失败");
      setOrders((current) => current.map((item) => item.id === order.id ? data.order! : item));
      if (banquetOrderId === order.id) setBanquetOrderId("");
      setNotice(`“${order.customerName}”的饭局已确认归档，对方下次可以重新点菜`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "归档失败，请稍后重试");
    } finally {
      setOrderArchiving("");
    }
  };

  const deleteArchivedOrder = async (order: Order) => {
    if (!isArchivedOrder(order)) return;
    setOrderDeleting(true);
    try {
      const response = await fetch("/api/orders", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: order.id, action: "delete-order" }) });
      const data = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) throw new Error(data.error || "删除失败");
      setOrders((current) => current.filter((item) => item.id !== order.id));
      delete draftCache.current[order.id];
      try { window.localStorage.removeItem("ade-banquet-recovery:" + order.id); } catch { /* ignore */ }
      if (banquetOrderId === order.id) {
        setBanquetOrderId("");
        setBanquetItems([]);
        setBanquetGuestCount(0);
        setBanquetTitle(activeBanquetTemplate.defaultTitle);
        setBanquetTemplateName(activeBanquetTemplate.name);
        setBanquetDate(kitchenDate());
        setBanquetMessage(activeBanquetTemplate.defaultMessage);
        setBanquetSubtitle(activeBanquetTemplate.subtitle);
        setBanquetOccasion(activeBanquetTemplate.occasion);
        setBanquetCourseEdits({});
        setBanquetDishEdits({});
      }
      setOrderPendingDelete(null);
      setNotice(`“${order.customerName}”的饭局已永久删除`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "饭局删除失败，请稍后重试");
    } finally {
      setOrderDeleting(false);
    }
  };

  const setCookingStepChecked = (key: string, checked: boolean) => {
    setCookingChecks((current) => {
      const next = { ...current, [key]: checked };
      if (!checked) delete next[key];
      window.localStorage.setItem("ade-kitchen-cooking-checks", JSON.stringify(next));
      return next;
    });
  };

  const renderOrderCard = (order: Order, archived = false, useOfficialMenu = false) => (
    <article className={`order-card${archived ? " archived" : ""}`} key={order.id}>
      <div className="order-top"><div><strong>{order.customerName}</strong><span>#{order.id.slice(-6).toUpperCase()}</span></div><em className={`status ${order.status}`}>{statusLabel[order.status]}</em></div>
      <div className="order-facts"><span>📅 {order.mealDate}</span><span>👥 {order.guestCount} 人</span></div>
      <div className="ordered-dishes">
        {(useOfficialMenu && parsePublishedMenu(order) ? productionItemsForOrder(order, dishCatalog) : parseItems(order).map((item) => ({ ...item, snapshot: parseDishSnapshot(order).find((dish) => dish.dishId === item.dishId), dish: dishCatalog.find((dish) => dish.id === item.dishId) }))).map((item) => <div key={item.dishId}><span>{item.snapshot?.name || item.dish?.name || "历史菜品"}</span>{!(useOfficialMenu && parsePublishedMenu(order)) && <strong>× {item.quantity}</strong>}</div>)}
      </div>
      {useOfficialMenu && parsePublishedMenu(order) && <p className="order-progress-note"><span>采购与制作按最近推送的正式菜单</span>重新推送菜单后，这里的菜品和食材需求会自动更新。</p>}
      {order.note && <p className="order-note">“{order.note}”</p>}
      {order.progressNote && <p className="order-progress-note"><span>最近通知</span>{order.progressNote}</p>}
      {order.dishesUpdatedAt && order.statusUpdatedAt && order.dishesUpdatedAt > order.statusUpdatedAt && <p className="order-change-alert"><strong>菜单有新变化</strong><span>接单后朋友又加菜或删菜，请重新核对采购与制作。</span></p>}
      {order.dishesUpdatedAt && order.publishedMenuUpdatedAt && order.dishesUpdatedAt > order.publishedMenuUpdatedAt && <p className="order-change-alert stale"><strong>正式菜单已过期</strong><span>当前推送早于最近选菜变化，请重新编排并推送。</span></p>}
      {order.statusUpdatedAt && <p className={`order-progress-read${order.statusReadAt === order.statusUpdatedAt ? " read" : ""}`}><span>{order.statusReadAt === order.statusUpdatedAt ? "✓ 至少一位朋友已读" : "○ 等待朋友确认"}</span>{order.statusReadAt === order.statusUpdatedAt ? "提醒已确认" : "朋友打开进度页后会在这里显示"}</p>}
      <div className="status-actions">
        {!archived && order.status === "new" && <button onClick={() => updateOrderStatus(order.id, "confirmed")}>确认接单</button>}
        {!archived && order.status === "confirmed" && <button onClick={() => updateOrderStatus(order.id, "shopping")}>开始买菜</button>}
        {!archived && order.status === "shopping" && <button onClick={() => updateOrderStatus(order.id, "preparing")}>开始制作</button>}
        {!archived && order.status === "preparing" && <button className="ready-alert" onClick={() => updateOrderStatus(order.id, "done")}><span aria-hidden="true">🔔</span> 通知开饭 · 强提醒</button>}
        {!archived && order.status === "done" && <button className="archive-confirm" disabled={orderArchiving === order.id} onClick={() => void archiveOrder(order)}><span aria-hidden="true">✓</span> {orderArchiving === order.id ? "正在归档…" : "确认归档这顿饭"}</button>}
        {archived && <button type="button" className="quiet" onClick={() => reuseOrderIntoBanquet(order)}>复用菜品编排</button>}
        {archived && <button className="quiet" onClick={() => updateOrderStatus(order.id, "confirmed")}>重新打开订单</button>}
        {archived && <button className="delete-order" onClick={() => setOrderPendingDelete(order)}>删除饭局</button>}
        {!archived && order.status !== "done" && <button className="quiet" onClick={() => updateOrderStatus(order.id, "cancelled")}>取消饭局</button>}
      </div>
    </article>
  );

  const updateIngredient = (rowId: string, field: keyof Ingredient, value: string) => {
    setIngredientRows((current) => current.map((row) => row.rowId === rowId
      ? { ...row, [field]: field === "amount" ? Number(value) : value }
      : row));
  };

  const previewLocalImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (imagePreview.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
    setNetworkImageUrl("");
    setNetworkPreviewState("");
    setImagePreview(file ? URL.createObjectURL(file) : "");
    setImageCrop(defaultImageCrop);
    setCropMode("");
    setAutoCropPending(Boolean(file));
  };

  const applySmartCrop = (image = coverImageRef.current) => {
    if (!image || !image.complete || !image.naturalWidth) return;
    setImageCrop(findSmartImageCrop(image));
    setCropMode("auto");
    setAutoCropPending(false);
  };

  const handleCoverImageLoad = (image: HTMLImageElement) => {
    coverImageRef.current = image;
    if (networkImageUrl.trim()) setNetworkPreviewState("ready");
    if (autoCropPending) applySmartCrop(image);
  };

  const handleCoverImageError = async () => {
    setAutoCropPending(false);
    setCropMode("");
    if (!networkImageUrl.trim()) return;
    setNetworkPreviewState("error");
    try {
      const response = await fetch(`/api/image-preview?url=${encodeURIComponent(networkImageUrl.trim())}`, { cache: "no-store" });
      const payload = await response.json() as { error?: string };
      setNotice(payload.error || "网络图片无法预览，请检查地址或换一张图片");
    } catch {
      setNotice("网络图片无法预览，请检查地址或换一张图片");
    }
  };

  const updateImageCrop = (next: Partial<ImageCrop>, mode: "auto" | "manual" = "manual") => {
    setImageCrop((current) => ({
      x: clamp(next.x ?? current.x, 0, 100),
      y: clamp(next.y ?? current.y, 0, 100),
      zoom: clamp(next.zoom ?? current.zoom, .6, 2.2),
    }));
    setCropMode(mode);
  };

  const startCoverDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!imagePreview) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    coverDragRef.current = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, crop: imageCrop };
  };

  const moveCoverDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = coverDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    updateImageCrop({
      x: drag.crop.x - (event.clientX - drag.clientX) / bounds.width * 80 / imageCrop.zoom,
      y: drag.crop.y - (event.clientY - drag.clientY) / bounds.height * 80 / imageCrop.zoom,
    });
  };

  const finishCoverDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (coverDragRef.current?.pointerId === event.pointerId) coverDragRef.current = null;
  };

  const clearRecipeScreenshots = () => {
    recipeScreenshotUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    recipeScreenshotUrlsRef.current = [];
    setRecipeScreenshots([]);
  };

  const selectRecipeScreenshots = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []).slice(0, 4);
    clearRecipeScreenshots();
    const screenshots = files.map((file) => ({ id: createClientRowId(), file, preview: URL.createObjectURL(file), rotation: 0 as const }));
    recipeScreenshotUrlsRef.current = screenshots.map((screenshot) => screenshot.preview);
    setRecipeScreenshots(screenshots);
    setRecipeDraft(null);
    setRecipeEngine("Qwen3-VL-Plus");
    event.target.value = "";
  };

  const rotateRecipeScreenshot = (id: string) => {
    setRecipeScreenshots((current) => current.map((screenshot) => screenshot.id === id
      ? { ...screenshot, rotation: ((screenshot.rotation + 90) % 360) as RecipeScreenshot["rotation"] }
      : screenshot));
    setRecipeDraft(null);
  };

  const removeRecipeScreenshot = (id: string) => {
    setRecipeScreenshots((current) => {
      const removed = current.find((screenshot) => screenshot.id === id);
      if (removed) URL.revokeObjectURL(removed.preview);
      recipeScreenshotUrlsRef.current = recipeScreenshotUrlsRef.current.filter((url) => url !== removed?.preview);
      return current.filter((screenshot) => screenshot.id !== id);
    });
    setRecipeDraft(null);
  };

  const fillDishForm = (draft: RecipeDraft) => {
    const form = dishFormRef.current;
    if (!form) return;
    const setValue = (name: string, value: string) => {
      const field = form.elements.namedItem(name);
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) field.value = value;
    };
    const setChecked = (name: string, checked: boolean) => {
      const field = form.elements.namedItem(name);
      if (field instanceof HTMLInputElement) field.checked = checked;
    };
    setValue("name", draft.name);
    const usesManagedCategory = managedCategories.some((category) => category.name === draft.category);
    setDishCategorySelection(usesManagedCategory ? draft.category : "__custom__");
    setCustomDishCategory(usesManagedCategory ? "" : draft.category);
    setValue("flavor", draft.flavor);
    setValue("minutes", String(draft.minutes));
    setValue("baseServings", String(draft.baseServings || 4));
    setValue("description", draft.description);
    setValue("slogan", draft.slogan || "");
    setValue("source", draft.source);
    setValue("steps", draft.steps.map((step, index) => `${index + 1}. ${step}`).join("\n"));
    setValue("seasons", (draft.seasons || []).join("、"));
    setValue("occasions", (draft.occasions || []).join("、"));
    setValue("dietary", (draft.dietary || []).join("、"));
    setValue("difficulty", draft.difficulty || "适中");
    setValue("recipeSummary", draft.recipeSummary || "");
    setValue("substitutions", JSON.stringify(draft.substitutions || []));
    setImageCrop(parseImageCrop(draft.imagePosition));
    setCropMode(draft.imagePosition ? "saved" : "");
    setAutoCropPending(false);
    setChecked("featured", Boolean(draft.featured));
    setChecked("available", draft.available !== false);
    setChecked("soldOut", Boolean(draft.soldOut));
    setIngredientRows(draft.ingredients.length
      ? draft.ingredients.map((ingredient) => ({ ...ingredient, rowId: createClientRowId() }))
      : [newIngredientRow()]);
    window.setTimeout(() => form.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  };

  const startEditingDish = (dish: ManagedDish) => {
    setEditingDish(dish);
    if (/^https?:\/\//i.test(dish.imageUrl || "")) {
      setNetworkImageUrl(dish.imageUrl || "");
      setNetworkPreviewState("loading");
      setImagePreview("");
    } else {
      setNetworkImageUrl("");
      setNetworkPreviewState("");
      setImagePreview(dish.imageUrl || "");
    }
    fillDishForm({
      name: dish.name, category: dish.category, description: dish.description, slogan: dish.slogan || "", flavor: dish.flavor,
      minutes: dish.minutes, baseServings: dish.baseServings || 4, source: dish.source || "",
      ingredients: dish.ingredients, steps: dish.steps || [], confidenceNotes: [],
      featured: dish.featured, available: dish.available, soldOut: dish.soldOut,
      seasons: dish.seasons, occasions: dish.occasions, dietary: dish.dietary,
      difficulty: dish.difficulty, recipeSummary: dish.recipeSummary, substitutions: dish.substitutions,
      imagePosition: dish.imagePosition,
    });
    setNotice(`正在编辑“${dish.name}”`);
  };

  const cancelEditingDish = () => {
    setEditingDish(null);
    dishFormRef.current?.reset();
    setIngredientRows([newIngredientRow()]);
    setImagePreview("");
    setNetworkImageUrl("");
    setNetworkPreviewState("");
    setImageCrop(defaultImageCrop);
    setCropMode("");
    setAutoCropPending(false);
    setDishCategorySelection("");
    setCustomDishCategory("");
  };

  const startNewDish = () => {
    cancelEditingDish();
    window.setTimeout(() => dishFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const analyzeRecipe = async () => {
    if (!recipeScreenshots.length && !recipeImportText.trim()) {
      setNotice("请先上传菜谱截图，或粘贴菜谱文字");
      return;
    }
    setRecipeImporting(true);
    try {
      const form = new FormData();
      recipeScreenshots.forEach(({ file }) => form.append("images", file));
      form.set("rotations", JSON.stringify(recipeScreenshots.map((screenshot) => screenshot.rotation)));
      form.set("text", recipeImportText);
      form.set("preferences", recipePreferences);
      const response = await fetch("/api/recipe-import", { method: "POST", body: form });
      const data = await response.json() as { draft?: RecipeDraft; mode?: string; model?: string; error?: string };
      if (!response.ok || !data.draft) throw new Error(data.error || "菜谱识别失败");
      setRecipeDraft(data.draft);
      setRecipeEngine(data.model || "通义千问");
      fillDishForm(data.draft);
      const summary = `${data.draft.ingredients.length} 种食材、${data.draft.steps.length} 个步骤`;
      setNotice(data.mode === "text-fallback" ? `已用文字模式拆解 ${summary}，请校对` : `识别完成：${summary}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "菜谱识别失败，请稍后重试");
    } finally {
      setRecipeImporting(false);
    }
  };

  const previewBulkRecipeFile = async (file: File) => {
    setBulkRecipeLoading("preview");
    setBulkRecipePreview(null);
    setBulkRecipeResult(null);
    try {
      const form = new FormData();
      form.set("action", "preview");
      form.set("file", file);
      const response = await fetch("/api/recipe-bulk-import", { method: "POST", body: form });
      const data = await response.json() as { preview?: BulkRecipePreview; error?: string };
      if (!response.ok || !data.preview) throw new Error(data.error || "菜谱文件预览失败");
      setBulkRecipePreview(data.preview);
      setNotice(`预览完成：将新增 ${data.preview.toInsert} 道、更新 ${data.preview.toUpdate} 道菜`);
    } catch (error) {
      setBulkRecipeFile(null);
      setNotice(error instanceof Error ? error.message : "菜谱文件预览失败");
    } finally {
      setBulkRecipeLoading(null);
    }
  };

  const selectBulkRecipeFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    setBulkRecipeFile(file);
    setBulkRecipePreview(null);
    setBulkRecipeResult(null);
    if (file) void previewBulkRecipeFile(file);
  };

  const confirmBulkRecipeImport = async () => {
    if (!bulkRecipeFile || !bulkRecipePreview) return setNotice("请先选择并预览菜谱 JSON 文件");
    setBulkRecipeLoading("import");
    try {
      const form = new FormData();
      form.set("action", "import");
      form.set("file", bulkRecipeFile);
      form.set("fingerprint", bulkRecipePreview.fingerprint);
      const response = await fetch("/api/recipe-bulk-import", { method: "POST", body: form });
      const data = await response.json() as { ok?: boolean; result?: BulkRecipeResult; error?: string };
      if (!response.ok || !data.ok || !data.result) throw new Error(data.error || "批量导入失败");
      setBulkRecipeResult(data.result);
      await Promise.all([loadDishes(), loadCategories()]);
      setNotice(`导入完成：新增 ${data.result.inserted} 道、更新 ${data.result.updated} 道菜，数据库已自动备份`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "批量导入失败，请稍后重试");
    } finally {
      setBulkRecipeLoading(null);
    }
  };

  const regenerateDishCopy = async (field: "description" | "slogan") => {
    const form = dishFormRef.current;
    if (!form) return;
    const fieldValue = (name: string) => {
      const input = form.elements.namedItem(name);
      return input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement ? input.value : "";
    };
    const name = fieldValue("name").trim();
    if (!name) return setNotice("请先填写菜名，再让千问生成文案");
    setCopyGenerating(field);
    try {
      const response = await fetch("/api/recipe-copy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          field,
          name,
          flavor: fieldValue("flavor"),
          ingredients: ingredientRows.map(({ name: ingredientName, amount, unit, type }) => ({ name: ingredientName, amount, unit, type })),
          steps: fieldValue("steps").split("\n").map((step) => step.replace(/^\s*\d+[.、）)]\s*/, "").trim()).filter(Boolean),
          currentDescription: fieldValue("description"),
          currentSlogan: fieldValue("slogan"),
          preferences: recipePreferences,
        }),
      });
      const data = await response.json() as { description?: string; slogan?: string; error?: string };
      const generated = field === "description" ? data.description : data.slogan;
      if (!response.ok || !generated) throw new Error(data.error || "千问没有返回可用文案");
      const target = form.elements.namedItem(field);
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) target.value = generated;
      setRecipeDraft((current) => current ? { ...current, [field]: generated } : current);
      setNotice(field === "description" ? "菜品介绍已重新生成，保存前可以继续修改" : "点菜口号已重新生成，保存前可以继续修改");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "文案生成失败，请稍后重试");
    } finally {
      setCopyGenerating(null);
    }
  };

  const submitDish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    setDishSubmitting(true);
    const form = new FormData(formElement);
    const resolvedCategory = dishCategorySelection === "__custom__" ? customDishCategory.trim() : dishCategorySelection;
    form.set("category", resolvedCategory);
    form.set("ingredients", JSON.stringify(ingredientRows.map(({ name, amount, unit, type }) => ({ name, amount, unit, type }))));
    if (!form.get("substitutions")) form.set("substitutions", JSON.stringify(recipeDraft?.substitutions || editingDish?.substitutions || []));
    if (editingDish) form.set("id", editingDish.id);
    try {
      if (networkImageUrl.trim() && networkPreviewState !== "ready") throw new Error("网络图片还没有预览成功，请稍等或换一个地址");
      if (imagePreview && (cropMode === "auto" || cropMode === "manual")) {
        const image = coverImageRef.current;
        if (!image) throw new Error("照片取景还没有准备好，请稍等一下再保存");
        const croppedCover = await createCroppedCoverFile(image, imageCrop, String(form.get("name") || "dish-cover"));
        form.set("image", croppedCover, croppedCover.name);
        form.delete("imageUrl");
        form.set("imagePosition", "center");
      }
      const response = await fetch("/api/dishes", { method: editingDish ? "PUT" : "POST", body: form });
      const data = await response.json() as { dish?: ManagedDish; error?: string };
      if (!response.ok || !data.dish) throw new Error(data.error || "菜品保存失败");
      setCustomDishes((current) => editingDish
        ? current.map((dish) => dish.id === data.dish!.id ? data.dish! : dish)
        : [data.dish!, ...current]);
      formElement.reset();
      if (imagePreview.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
      setImagePreview("");
      setNetworkImageUrl("");
      setNetworkPreviewState("");
      setImageCrop(defaultImageCrop);
      setCropMode("");
      setAutoCropPending(false);
      setIngredientRows([newIngredientRow()]);
      setDishCategorySelection("");
      setCustomDishCategory("");
      setRecipeDraft(null);
      setRecipeImportText("");
      clearRecipeScreenshots();
      setNotice(editingDish ? `“${data.dish.name}”已保存更新` : `“${data.dish.name}”已加入菜单`);
      setEditingDish(null);
      await loadCategories();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "菜品保存失败");
    } finally {
      setDishSubmitting(false);
    }
  };

  const saveRecipePreferences = async () => {
    const response = await fetch("/api/recipe-preferences", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ preferences: recipePreferences }) });
    setNotice(response.ok ? "主厨习惯已记住，下次识别会优先参考" : "主厨习惯保存失败");
  };

  const copyInviteLink = async (invite: DinnerInvite) => {
    const url = `${PUBLIC_SITE_ORIGIN}/invite/${invite.token}`;
    setCreatedInvite(invite);
    setCreatedInviteUrl(url);
    try {
      let copied = false;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(url);
          copied = true;
        } catch { /* 鏃犳潈闄愭椂缁х画浣跨敤鍏煎鍥為€€ */ }
      }
      if (!copied) {
        const input = document.createElement("textarea");
        input.value = url;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        input.remove();
      }
      setNotice("邀请链接已复制，直接发给朋友即可");
    } catch {
      setNotice("链接已生成，请复制下方地址发给朋友");
    }
  };

  const changeInviteDate = async (invite: DinnerInvite, mealDate: string) => {
    try {
      const response = await fetch("/api/invites", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: invite.id, mealDate }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "日期保存失败");
      setInvites(current => current.map(item => item.id === invite.id ? data.invite : item));
      await loadOrders(true);
    } catch (error) { setNotice(error instanceof Error ? error.message : "日期保存失败"); }
  };

  const handleChefSubmitUnlockTap = () => {
    const now = Date.now();
    const taps = now - chefSubmitTapRef.current.lastAt <= 1400 ? chefSubmitTapRef.current.count + 1 : 1;
    chefSubmitTapRef.current = { count: taps, lastAt: now };
    if (taps < 5) return;
    chefSubmitTapRef.current = { count: 0, lastAt: 0 };
    setChefSubmitUnlocked((current) => !current);
    setSharedSubmitInviteId("");
    setNotice(chefSubmitUnlocked ? "主厨提交入口已收起" : "主厨提交入口已开启");
  };

  const submitSharedInviteMenu = async (event: FormEvent<HTMLFormElement>, invite: DinnerInvite) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const guestCount = Number(values.get("guestCount"));
    if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > 20) return setNotice("用餐人数需为 1–20 人");
    const menuResponse = await fetch(`/api/invites/${invite.token}`);
    const menuData = await menuResponse.json() as { shared?: SharedDinner; error?: string };
    if (!menuResponse.ok || !menuData.shared) return setNotice(menuData.error || "读取共享菜单失败，请重试");
    const dishes = menuData.shared.aggregate.filter((item) => item.quantity > 0);
    if (!dishes.length) return setNotice("朋友还没有选菜，等菜单同步后再提交");
    const dishNames = dishes.map((item) => `${dishCatalog.find((dish) => dish.id === item.dishId)?.name || "菜品"} × ${item.quantity}`).join("、");
    if (!window.confirm(`确认提交这桌菜单吗？\n\n${dishNames}\n\n用餐人数：${guestCount} 人\n提交后，朋友页面会转入实时进度。`)) return;
    setSubmitting(true);
    try {
      const response = await fetch(`/api/invites/${invite.token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "submit", displayName: "主厨", guestCount, note: values.get("note") }),
      });
      const data = await response.json() as { error?: string; order?: Order };
      if (!response.ok || !data.order) throw new Error(data.error || "共享菜单提交失败");
      setInvites((current) => current.map((item) => item.id === invite.id ? { ...item, sharedOrderId: data.order!.id } : item));
      setSharedSubmitInviteId("");
      setChefSubmitUnlocked(false);
      setNotice("大家选的菜单已由主厨统一提交，饭局已送进厨房 🍽️");
      setChefView("accepting");
      await Promise.all([loadOrders(true), loadInvites()]);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "共享菜单提交失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const createInvite = async () => {
    if (inviteCreating) return;
    setInviteCreating(true);
    try {
      const response = await fetch("/api/invites", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quickCreate: true, mealDate: inviteDate }) });
      const data = await response.json().catch(() => ({})) as { invite?: DinnerInvite; error?: string };
      if (!response.ok || !data.invite) throw new Error(data.error || `邀请创建失败（${response.status}）`);
      const invite = data.invite;
      setInvites((current) => [invite, ...current]);
      setCreatedInvite(invite);
      setCreatedInviteUrl(`${PUBLIC_SITE_ORIGIN}/invite/${invite.token}`);
      setNotice("共享饭局已生成，复制链接或二维码发给朋友即可一起选菜");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "邀请创建失败，请稍后重试");
    } finally {
      setInviteCreating(false);
    }
  };

  const shareInvite = async (invite: DinnerInvite) => {
    const url = `${PUBLIC_SITE_ORIGIN}/invite/${invite.token}`;
    setCreatedInvite(invite);
    setCreatedInviteUrl(url);
    const canShare = typeof navigator.share === "function";
    try {
      if (canShare) await navigator.share({ title: invite.title, text: invite.message || "来阿德小厨房点菜吧", url });
      else await copyInviteLink(invite);
      setNotice(canShare ? "邀请卡已打开分享" : "邀请链接已复制");
    } catch (error) { if ((error as Error).name !== "AbortError") setNotice("分享失败，请稍后重试"); }
  };

  const generateInviteQr = async (invite: DinnerInvite) => {
    const url = `${PUBLIC_SITE_ORIGIN}/invite/${invite.token}`;
    setQrInvite(invite);
    setQrDataUrl("");
    setQrGenerating(true);
    try {
      const QRCode = await import("qrcode");
      const dataUrl = await QRCode.toDataURL(url, {
        width: 720,
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#2c211d", light: "#fffdf8" },
      });
      setQrDataUrl(dataUrl);
    } catch {
      setQrInvite(null);
      setNotice("二维码生成失败，请稍后重试");
    } finally {
      setQrGenerating(false);
    }
  };

  const downloadInviteQr = () => {
    if (!qrDataUrl || !qrInvite) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `ade-kitchen-${qrInvite.title || "邀请"}-二维码.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setNotice("二维码图片已保存，可发送给朋友扫码");
  };

  const shareInviteQr = async () => {
    if (!qrDataUrl || !qrInvite) return;
    setQrSharing(true);
    try {
      const blob = await (await fetch(qrDataUrl)).blob();
      const file = new File([blob], `ade-kitchen-${qrInvite.title || "邀请"}-二维码.png`, { type: "image/png" });
      if (typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: qrInvite.title, text: qrInvite.message || "来阿德小厨房一起点菜" });
        setNotice("二维码已打开系统分享");
      } else {
        downloadInviteQr();
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") setNotice("二维码分享失败，请先保存图片");
    } finally {
      setQrSharing(false);
    }
  };

  const toggleInvite = async (invite: DinnerInvite) => {
    const response = await fetch("/api/invites", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: invite.id, active: !invite.active }) });
    if (!response.ok) return setNotice("邀请状态更新失败");
    setInvites((current) => current.map((item) => item.id === invite.id ? { ...item, active: !item.active } : item));
  };

  const deleteInvite = async (invite: DinnerInvite) => {
    if (!window.confirm(`确定删除“${invite.title}”这份邀请吗？删除后，朋友将不能再通过这条链接进入，但已经形成的订单和餐桌日记会保留。`)) return;
    const response = await fetch(`/api/invites?id=${encodeURIComponent(invite.id)}`, { method: "DELETE", credentials: "same-origin" });
    const data = await response.json().catch(() => ({})) as { error?: string };
    if (!response.ok) return setNotice(data.error || "邀请删除失败");
    setInvites((current) => current.filter((item) => item.id !== invite.id));
    if (createdInvite?.id === invite.id) setCreatedInvite(null);
    setNotice("邀请已删除，相关订单和餐桌日记仍然保留");
  };

  const saveJournal = async (event: FormEvent<HTMLFormElement>, order: Order) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget); form.set("orderId", order.id);
    const response = await fetch("/api/journals", { method: "POST", body: form });
    const data = await response.json() as { journal?: DinnerJournal; error?: string };
    if (!response.ok || !data.journal) return setNotice(data.error || "餐桌日记保存失败");
    setJournals((current) => [data.journal!, ...current.filter((item) => item.id !== data.journal!.id && item.orderId !== order.id)]);
    setNotice("餐桌日记已保存，朋友的进度页也会看到");
  };

  const deleteJournal = async (journal: DinnerJournal) => {
    if (!window.confirm("确定删除这篇餐桌日记吗？日记文字和已上传照片会一并删除，但饭局订单会保留。")) return;
    const response = await fetch(`/api/journals?id=${encodeURIComponent(journal.id)}`, { method: "DELETE" });
    const data = await response.json() as { error?: string };
    if (!response.ok) return setNotice(data.error || "餐桌日记删除失败");
    setJournals((current) => current.filter((item) => item.id !== journal.id));
    setNotice("餐桌日记已删除，这场饭仍保留在订单归档中");
  };

  const toggleDish = async (dish: ManagedDish) => {
    try {
      const response = await fetch("/api/dishes", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: dish.id, active: !dish.active }),
      });
      const data = await response.json() as { dish?: ManagedDish; error?: string };
      if (!response.ok || !data.dish) throw new Error(data.error || "更新失败");
      await loadDishes();
      setNotice(data.dish.active ? `“${dish.name}”已恢复，可以继续编辑和上架` : `“${dish.name}”已归档`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "菜品状态更新失败");
    }
  };

  const setDishFlag = async (dish: ManagedDish, field: "featured" | "available" | "soldOut", value: boolean) => {
    const response = await fetch("/api/dishes", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: dish.id, [field]: value }) });
    const data = await response.json() as { dish?: ManagedDish; error?: string };
    if (!response.ok || !data.dish) return setNotice(data.error || "菜品状态更新失败");
    setCustomDishes((current) => current.map((item) => item.id === dish.id ? data.dish! : item));
  };

  const deleteDish = async (dish: ManagedDish) => {
    if (!window.confirm(`确定永久删除“${dish.name}”吗？一般建议先归档，历史订单仍会保留菜名。`)) return;
    try {
      const response = await fetch(`/api/dishes?id=${encodeURIComponent(dish.id)}`, { method: "DELETE" });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "删除失败");
      setCustomDishes((current) => current.filter((item) => item.id !== dish.id));
      setSelectedRecipeIds((current) => current.filter((id) => id !== dish.id));
      setNotice(`“${dish.name}”已从菜单删除`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "删除失败");
    }
  };

  const compiledMenuFontCss = useMemo(() => menuFontCss(menuFonts), [menuFonts]);

  useEffect(() => {
    if (chefView !== "banquet" && chefView !== "accepting") return;
    if (typeof document === "undefined" || !("fonts" in document)) return;
    let cancelled = false;
    const warmFonts = async () => {
      await Promise.resolve();
      const ordered = [
        ...menuFonts.filter((f) => f.id === banquetFontId),
        ...menuFonts.filter((f) => f.id !== banquetFontId),
      ].filter((f) => f.id !== "system-serif" && Boolean(f.fileUrl));
      for (const font of ordered) {
        if (cancelled) return;
        const spec = `400 24px "AdeMenuFont-${font.id}"`;
        if (document.fonts.check(spec)) {
          setLoadedMenuFonts((cur) => (cur[font.id] ? cur : { ...cur, [font.id]: true }));
          continue;
        }
        if (font.id === banquetFontId) setLoadingMenuFontId(font.id);
        try {
          await document.fonts.load(spec, "阿德小厨房今晚家宴菜品");
          if (!cancelled) {
            setLoadedMenuFonts((cur) => (cur[font.id] ? cur : { ...cur, [font.id]: true }));
          }
        } catch { /* ignore individual font load error */ }
        if (!cancelled && font.id === banquetFontId) setLoadingMenuFontId("");
      }
    };
    void warmFonts();
    return () => {
      cancelled = true;
    };
  }, [chefView, menuFonts, banquetFontId]);

  const selectBanquetFont = (fontId: string) => {
    setBanquetFontId(fontId);
    if (fontId === "system-serif" || typeof document === "undefined" || !("fonts" in document)) return;
    const spec = `400 24px "AdeMenuFont-${fontId}"`;
    if (document.fonts.check(spec)) {
      setLoadedMenuFonts((cur) => (cur[fontId] ? cur : { ...cur, [fontId]: true }));
      return;
    }
    setLoadingMenuFontId(fontId);
    void document.fonts.load(spec, "阿德小厨房今晚家宴菜品")
      .then(() => setLoadedMenuFonts((cur) => ({ ...cur, [fontId]: true })))
      .catch(() => {})
      .finally(() => setLoadingMenuFontId((cur) => (cur === fontId ? "" : cur)));
  };

  const renderBanquetComposer = () => (
    <section className="banquet-builder acceptance-composer" aria-labelledby="banquet-builder-title">
      <div className="banquet-tools panel">
        <div className="panel-title"><div><span>ORDER TO MENU</span><h2 id="banquet-builder-title">把点单编成正式宴席菜单</h2></div><small>接单 → 编排 → 导出</small></div>
        <div className="banquet-step-tabs" role="tablist" aria-label="宴席编排步骤">
          <button type="button" role="tab" aria-selected={banquetEditorTab === "setup"} className={banquetEditorTab === "setup" ? "active" : ""} onClick={() => setBanquetEditorTab("setup")}>1. 饭局与模板</button>
          <button type="button" role="tab" aria-selected={banquetEditorTab === "copy"} className={banquetEditorTab === "copy" ? "active" : ""} onClick={() => setBanquetEditorTab("copy")}>2. 文字与字体</button>
          <button type="button" role="tab" aria-selected={banquetEditorTab === "dishes"} className={banquetEditorTab === "dishes" ? "active" : ""} onClick={() => setBanquetEditorTab("dishes")}>3. 调整菜品 ({banquetDishes.length})</button>
        </div>
        <div className="banquet-tool-body">
          <div className={`banquet-step${banquetEditorTab === "setup" ? "" : " is-tab-hidden"}`}>
            <div className="banquet-step-title"><b>1</b><div><strong>选择这场饭局</strong><small>菜品、人数、日期与客人留言会一起带入</small></div></div>
            <select value={banquetOrderId} onChange={(event) => composeFromOrder(event.target.value)} aria-label="选择朋友的订单">
              <option value="">选择一个订单…</option>
              {activeOrders.map((order) => <option value={order.id} key={order.id}>{order.customerName} · {order.mealDate} · {parseItems(order).length} 道菜</option>)}
            </select>
            <button type="button" className="quiet banquet-free-menu-button" onClick={startFreeBanquet}>＋ 新建自由菜单</button>
            {selectedBanquetOrder && <p className={parsePublishedMenu(selectedBanquetOrder) ? "banquet-publish-state published" : "banquet-publish-state"}><span>{parsePublishedMenu(selectedBanquetOrder) ? "✓" : "○"}</span>{parsePublishedMenu(selectedBanquetOrder) ? <>{`已推送过正式菜单 · ${selectedBanquetOrder.publishedMenuUpdatedAt ? new Date(selectedBanquetOrder.publishedMenuUpdatedAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "可再次更新"}`}<small className={selectedBanquetOrder.menuReadAt === selectedBanquetOrder.publishedMenuUpdatedAt ? "menu-read-state read" : "menu-read-state"}>{selectedBanquetOrder.menuReadAt === selectedBanquetOrder.publishedMenuUpdatedAt ? "✓ 至少一位朋友已读" : "○ 等待朋友查看"}</small></> : "这份订单还没有收到正式宴席菜单"}</p>}
            {activeOrders.length === 0 && <p className="banquet-hint">目前没有进行中的订单，也可以先从下方菜谱库加入菜品，做一张备用菜单。</p>}
          </div>

          <div className={`banquet-step${banquetEditorTab === "setup" ? "" : " is-tab-hidden"}`}>
            <div className="banquet-step-title"><b>2</b><div><strong>选择与场合一致的模板</strong><small>模板会同步匹配标题、祝福语、配色和装饰元素</small></div></div>
            <div className="template-picker">
              {banquetTemplates.map((template) => <button type="button" className={banquetTemplate === template.id ? `template-choice ${template.id} active` : `template-choice ${template.id}`} key={template.id} onClick={() => selectBanquetTemplate(template)}><span>{template.mark}</span><strong>{template.name}</strong><small>{template.occasion}</small></button>)}
            </div>
          </div>

          <div className={`banquet-step${banquetEditorTab === "copy" ? "" : " is-tab-hidden"}`}>
            <div className="banquet-step-title"><b>3</b><div><strong>确认宴席文字与字体</strong><small>自动匹配模板后，仍可改成你自己的语气</small></div></div>
            <div className="banquet-fields">
              <label><span>菜单标题</span><input value={banquetTitle} onChange={(event) => setBanquetTitle(event.target.value)} maxLength={32} /></label>
              <label><span>菜单署名</span><input value={banquetTemplateName} onChange={(event) => setBanquetTemplateName(event.target.value)} maxLength={24} /></label>
              <label><span>用餐日期</span><input type="date" value={banquetDate} onChange={(event) => setBanquetDate(event.target.value)} /></label>
              <label><span>聚会时间</span><input type="time" value={banquetTime} onChange={(event) => setBanquetTime(event.target.value)} /></label>
              <label><span>菜单副标题</span><input value={banquetSubtitle} onChange={(event) => setBanquetSubtitle(event.target.value)} maxLength={60} /></label>
              <label><span>场合文字</span><input value={banquetOccasion} onChange={(event) => setBanquetOccasion(event.target.value)} maxLength={32} /></label>
              <label><span>用餐人数</span><input type="number" min="1" max="20" value={banquetGuestCount || ""} placeholder="自由菜单可选" onChange={(event) => setBanquetGuestCount(Math.min(20, Math.max(0, Number(event.target.value) || 0)))} /></label>
              <div className="wide"><span>菜单字体</span><select value={banquetFontId} onChange={(event) => selectBanquetFont(event.target.value)}>{menuFonts.map((font) => <option key={font.id} value={font.id}>{font.name} · {font.style}</option>)}</select><small className={`banquet-font-specimen menu-font-${banquetFontId}`}>阿德小厨房 · 今晚家宴 · {menuFonts.find((font) => font.id === banquetFontId)?.style || "当前模板默认字体"}</small><small className="banquet-font-hint">选择模板时会先套用该模板的默认字体；手动选择后会随草稿和正式菜单保存。</small><MenuFontLibrary fonts={menuFonts} selectedId={banquetFontId} onFontsChange={setMenuFonts} onSelect={selectBanquetFont} onFontReady={(id) => setLoadedMenuFonts((cur) => ({ ...cur, [id]: true }))} /></div>
              <label className="wide"><span>写给客人的话</span><input value={banquetMessage} onChange={(event) => setBanquetMessage(event.target.value)} maxLength={70} /></label>
              <label className="wide"><span>菜单落款</span><input value={banquetChefCredit} onChange={(event) => setBanquetChefCredit(event.target.value)} maxLength={50} /></label>
            </div>
          </div>

          <div className={`banquet-step${banquetEditorTab === "dishes" ? "" : " is-tab-hidden"}`}>
            <div className="banquet-step-title"><b>4</b><div><strong>调整菜品和栏目</strong><small>按前菜 → 热菜 → 主食 → 汤饮甜品自动排列，栏目内仍可手动调整</small></div></div>
            <div className="banquet-add-row"><select value={banquetDishId} onChange={(event) => setBanquetDishId(event.target.value)} aria-label="从菜谱库选择菜品"><option value="">从我的菜谱库添加…</option>{dishCatalog.filter((dish) => !banquetItems.some((item) => item.dishId === dish.id)).map((dish) => <option value={dish.id} key={dish.id}>{dish.name} · {dish.category}</option>)}</select><button type="button" onClick={addBanquetDish}>＋ 加入</button></div>
            <div className="temporary-banquet-dish">
              <div><strong>临时加一道菜</strong><small>只加入这张宴席菜单，不会新建菜谱</small></div>
              <label><span>菜名</span><input value={temporaryDishName} maxLength={40} onChange={(event) => setTemporaryDishName(event.target.value)} placeholder="输入菜名" /></label>
              <label><span>菜品介绍</span><textarea value={temporaryDishDescription} maxLength={180} onChange={(event) => setTemporaryDishDescription(event.target.value)} placeholder="可自己填写，也可以先让千问生成（最多 35 字）" /></label>
              <div className="temporary-banquet-dish-actions"><button type="button" className="quiet" onClick={() => void generateTemporaryDishDescription()} disabled={temporaryDishGenerating || !temporaryDishName.trim()}>{temporaryDishGenerating ? "千问生成中…" : "✦ 千问写介绍"}</button><button type="button" onClick={addTemporaryBanquetDish} disabled={!temporaryDishName.trim() || !temporaryDishDescription.trim()}>＋ 加入菜单</button></div>
            </div>
            {banquetDishes.length === 0 ? <div className="banquet-empty"><span>宴</span><p>选择一个订单，或从菜谱库、临时加菜入口加入第一道菜。</p></div> : <div className="banquet-arrangement">
              <p className="banquet-auto-order-note"><span>✓</span>换栏目后会自动归位；上下箭头只调整同一栏目的出菜先后。</p>
              {banquetCourses.map((banquetCourse) => {
                const courseDishes = banquetDishes.filter((item) => item.course === banquetCourse.id);
                if (!courseDishes.length) return null;
                return <section className="banquet-course-group" key={banquetCourse.id}>
                  <header><div><input className="banquet-course-label-input" value={courseText(banquetCourse).label} onChange={(event) => setBanquetCourseEdits((current) => ({ ...current, [banquetCourse.id]: { ...courseText(banquetCourse), label: event.target.value } }))} aria-label={`${banquetCourse.label}中文栏目名`} /><input className="banquet-course-english-input" value={courseText(banquetCourse).english} onChange={(event) => setBanquetCourseEdits((current) => ({ ...current, [banquetCourse.id]: { ...courseText(banquetCourse), english: event.target.value } }))} aria-label={`${banquetCourse.label}英文栏目名`} /></div><span>{courseDishes.length} 道</span></header>
                  <div>{courseDishes.map(({ dish, course }, courseIndex) => {
                    const menuIndex = banquetDishes.findIndex((item) => item.dish.id === dish.id);
                    const text = dishText(dish);
                    return <article key={dish.id}><span className="arrange-number">{String(menuIndex + 1).padStart(2, "0")}</span><div className="banquet-dish-edit-fields"><input value={text.name} onChange={(event) => setBanquetDishEdits((current) => ({ ...current, [dish.id]: { ...dishText(dish), name: event.target.value } }))} aria-label={`${dish.name}菜单名称`} /><input value={text.description} onChange={(event) => setBanquetDishEdits((current) => ({ ...current, [dish.id]: { ...dishText(dish), description: event.target.value } }))} aria-label={`${dish.name}菜单介绍`} /></div><select value={course} onChange={(event) => updateBanquetCourse(dish.id, event.target.value as BanquetCourse)} aria-label={`${dish.name}所属栏目`}>{banquetCourses.map((item) => <option value={item.id} key={item.id}>{courseText(item).label}</option>)}</select><div className="arrange-actions"><button type="button" onClick={() => moveBanquetDish(dish.id, -1)} disabled={courseIndex === 0} aria-label={`在${banquetCourse.label}中上移${dish.name}`}>↑</button><button type="button" onClick={() => moveBanquetDish(dish.id, 1)} disabled={courseIndex === courseDishes.length - 1} aria-label={`在${banquetCourse.label}中下移${dish.name}`}>↓</button><button type="button" className="remove" onClick={() => setBanquetItems((current) => current.filter((item) => item.dishId !== dish.id))} aria-label={`移除${dish.name}`}>×</button></div></article>;
                  })}</div>
                </section>;
              })}
            </div>}
          </div>
        </div>
      </div>

      <aside className="banquet-preview-wrap">
        <div className="banquet-quick-fonts" aria-label="快速切换菜单字体">
          <span className="banquet-quick-fonts-label">字体秒切{loadingMenuFontId ? "（加载中…）" : ""}</span>
          <div className="banquet-quick-fonts-list">
            {menuFonts.map((font) => (
              <button
                type="button"
                key={font.id}
                className={`banquet-font-pill${banquetFontId === font.id ? " active" : ""}${loadedMenuFonts[font.id] ? " ready" : ""}`}
                onClick={() => selectBanquetFont(font.id)}
              >
                {font.name}
                {loadingMenuFontId === font.id ? <em>…</em> : loadedMenuFonts[font.id] ? <i>✓</i> : null}
              </button>
            ))}
          </div>
        </div>
        <div className="banquet-text-scale-bar" aria-label="整体文字比例缩放">
          <span className="banquet-quick-fonts-label">整体字号 {Math.round(banquetTextScale * 100)}%</span>
          <input
            type="range"
            min="0.8"
            max="1.4"
            step="0.05"
            value={banquetTextScale}
            aria-label="菜单文字整体比例缩放"
            onChange={(event) => setBanquetTextScale(Number(event.target.value))}
          />
          <div className="banquet-zoom-controls">
            {([
              { label: "小", val: 0.85 },
              { label: "标准", val: 1 },
              { label: "大", val: 1.15 },
              { label: "特大", val: 1.3 },
            ] as const).map((preset) => (
              <button
                type="button"
                key={preset.label}
                className={Math.abs(banquetTextScale - preset.val) < 0.01 ? "active" : ""}
                onClick={() => setBanquetTextScale(preset.val)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        <div className="menu-description-control">
          <button type="button" aria-pressed={banquetShowDescriptions} onClick={() => setBanquetShowDescriptions((current) => !current)}>{banquetShowDescriptions ? "隐藏菜品介绍" : "显示菜品介绍"}</button>
          <div className="banquet-zoom-controls" aria-label="预览缩放">
            {([1, 1.15, 1.3] as const).map((level) => (
              <button type="button" key={level} className={banquetPreviewZoom === level ? "active" : ""} onClick={() => setBanquetPreviewZoom(level)}>
                {level === 1 ? "视图 100%" : level === 1.15 ? "视图 115%" : "视图 130%"}
              </button>
            ))}
            <button type="button" onClick={() => setBanquetFullscreenOpen(true)}>全屏看清</button>
          </div>
        </div>
        <div className={`banquet-preview-stage${banquetPreviewZoom > 1 ? " is-zoomed" : ""}`}>
          <div className="banquet-preview-scaler" style={banquetPreviewZoom > 1 ? { zoom: banquetPreviewZoom } : undefined}>
            <div ref={banquetPreviewRef} className={`banquet-preview template-${banquetTemplate} menu-font-${banquetFontId}`} style={{ "--menu-text-scale": String(banquetTextScale) } as CSSProperties}>
              <div className="menu-card-header">
                {banquetTemplate === "archive-ledger" && <ArchiveCardArc id="archive-ledger-arc" />}
                {banquetTemplate !== "archive-ledger" && <small>阿德小厨房 · PRIVATE KITCHEN</small>}
                {banquetTemplate !== "archive-ledger" && <h2>{banquetTitle || activeBanquetTemplate.defaultTitle}</h2>}
                {banquetTemplate !== "archive-ledger" && <p><strong>{banquetTemplateName || activeBanquetTemplate.name}</strong><span>{banquetSubtitle || activeBanquetTemplate.subtitle}</span></p>}
                <div className="archive-card-meta"><span>{banquetDate || "择日相聚"}{banquetTime ? ` · ${banquetTime}` : ""}</span>{banquetTemplate !== "archive-ledger" && <span>{banquetOccasion || activeBanquetTemplate.occasion}</span>}{banquetGuestCount > 0 && <span>{banquetGuestCount} 位宾客</span>}</div>
                {banquetTemplate === "archive-ledger" && <div className="archive-card-ribbon">{banquetTitle || activeBanquetTemplate.defaultTitle}</div>}
              </div>
              {banquetTemplate === "archive-ledger" && <ArchiveSideNotes />}
              <MenuCardCourses template={banquetTemplate} showDescriptions={banquetShowDescriptions}
                courses={banquetCourses.map(course => ({ ...course, ...courseText(course), dishes: banquetDishes.filter(item => item.course === course.id).map(({ dish }) => dishText(dish)) }))}
                emptyContent={<div className="menu-card-placeholder"><span>MENU</span><p>加入菜品后，这里会生成与“{activeBanquetTemplate.name}”相匹配的完整菜单。</p></div>} />
              <div className="menu-card-footer"><span>—</span><p>{banquetMessage || activeBanquetTemplate.defaultMessage}</p><small>{banquetChefCredit}</small></div>
            </div>
          </div>
        </div>
        <button type="button" className="publish-menu-button" disabled={menuPublishing || !selectedBanquetOrder || !banquetDishes.length} onClick={() => void publishBanquetMenu()}><span aria-hidden="true">↗</span><strong>{menuPublishing ? "正在推送菜单…" : parsePublishedMenu(selectedBanquetOrder) ? "更新朋友端正式菜单" : "推送到点菜人的进度页"}</strong><small>{selectedBanquetOrder ? `发给 ${selectedBanquetOrder.customerName} · 之后修改可再次推送` : "自由菜单可直接导出 PNG、JPG 或 PDF"}</small></button>
        <div className="preview-actions"><button type="button" className="quiet" onClick={() => { setBanquetItems([]); setBanquetOrderId(""); setBanquetGuestCount(0); setBanquetTextScale(1); setBanquetFontId(defaultFontForTemplate(activeBanquetTemplate.id, menuFonts)); setBanquetTitle(activeBanquetTemplate.defaultTitle); setBanquetTemplateName(activeBanquetTemplate.name); setBanquetDate(kitchenDate()); setBanquetMessage(activeBanquetTemplate.defaultMessage); setBanquetSubtitle(activeBanquetTemplate.subtitle); setBanquetOccasion(activeBanquetTemplate.occasion); setBanquetDishEdits({}); setBanquetCourseEdits({}); }}>清空重排</button><div className="export-options" aria-label="导出菜单格式"><button type="button" className="export" disabled={menuExporting !== null} onClick={() => exportBanquetMenu("png")}>{menuExporting === "png" ? "生成中…" : "PNG 图片"}</button><button type="button" className="export" disabled={menuExporting !== null} onClick={() => exportBanquetMenu("jpeg")}>{menuExporting === "jpeg" ? "生成中…" : "JPG 图片"}</button><button type="button" className="export" disabled={menuExporting !== null} onClick={() => exportBanquetMenu("pdf")}>{menuExporting === "pdf" ? "生成中…" : "PDF 文件"}</button></div></div>
        <p className="preview-tip">推送后，朋友的实时进度页会自动出现这张菜单；PNG、JPG 适合发微信，PDF 适合留存。</p>
      </aside>

      {banquetFullscreenOpen && (
        <div className="overlay banquet-fullscreen-overlay" onMouseDown={(event) => event.target === event.currentTarget && setBanquetFullscreenOpen(false)}>
          <div className="banquet-fullscreen-shell">
            <div className="banquet-fullscreen-bar">
              <strong>全屏高清预览 · {activeBanquetTemplate.name}</strong>
              <button type="button" onClick={() => setBanquetFullscreenOpen(false)}>关闭预览 ×</button>
            </div>
            <div className="banquet-fullscreen-body">
              <div className={`banquet-preview is-fullscreen template-${banquetTemplate} menu-font-${banquetFontId}`} style={{ "--menu-text-scale": String(banquetTextScale) } as CSSProperties}>
                <div className="menu-card-header">
                  {banquetTemplate === "archive-ledger" && <ArchiveCardArc id="archive-ledger-arc-full" />}
                  {banquetTemplate !== "archive-ledger" && <small>阿德小厨房 · PRIVATE KITCHEN</small>}
                  {banquetTemplate !== "archive-ledger" && <h2>{banquetTitle || activeBanquetTemplate.defaultTitle}</h2>}
                  {banquetTemplate !== "archive-ledger" && <p><strong>{banquetTemplateName || activeBanquetTemplate.name}</strong><span>{banquetSubtitle || activeBanquetTemplate.subtitle}</span></p>}
                  <div className="archive-card-meta"><span>{banquetDate || "择日相聚"}{banquetTime ? ` · ${banquetTime}` : ""}</span>{banquetTemplate !== "archive-ledger" && <span>{banquetOccasion || activeBanquetTemplate.occasion}</span>}{banquetGuestCount > 0 && <span>{banquetGuestCount} 位宾客</span>}</div>
                  {banquetTemplate === "archive-ledger" && <div className="archive-card-ribbon">{banquetTitle || activeBanquetTemplate.defaultTitle}</div>}
                </div>
                {banquetTemplate === "archive-ledger" && <ArchiveSideNotes />}
                <MenuCardCourses template={banquetTemplate} showDescriptions={banquetShowDescriptions}
                  courses={banquetCourses.map(course => ({ ...course, ...courseText(course), dishes: banquetDishes.filter(item => item.course === course.id).map(({ dish }) => dishText(dish)) }))}
                  emptyContent={<div className="menu-card-placeholder"><span>MENU</span><p>加入菜品后，这里会生成完整菜单。</p></div>} />
                <div className="menu-card-footer"><span>—</span><p>{banquetMessage || activeBanquetTemplate.defaultMessage}</p><small>{banquetChefCredit}</small></div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );

  
  const statusUpdateOrder = statusUpdateDraft ? orders.find((order) => order.id === statusUpdateDraft.orderId) ?? null : null;

  
  return (
    <main className="chef-shell">
      <style>{compiledMenuFontCss}</style>
      <header className="topbar">
          <Link className="brand" href="/" aria-label="回到菜单">
            <span className="brand-mark">德</span>
            <span><strong>阿德小厨房</strong><small>只招待我喜欢的人</small></span>
          </Link>
          <nav className="mode-switch" aria-label="页面切换">
            <Link href="/">朋友点菜</Link>
            <Link className="active" href="/chef">主厨入口</Link>
            {chefUser && <span className="chef-user">{chefUser}</span>}
            {showChefLogout && <form className="chef-logout" action="/api/auth/logout" method="post"><button type="submit">退出</button></form>}
          </nav>
      </header>

        <section className="chef-page">
          <div className="chef-heading">
            <div><span className="eyebrow">KITCHEN WORKFLOW</span><h1>主厨工作台</h1><p>从接单、买菜、制作到开饭，按厨房真正的顺序一步一步完成。</p></div>
            <div className="chef-heading-actions"><div className={`kitchen-status-toggle ${kitchenOpen ? "open" : "closed"}`}><i></i><button type="button" className="kitchen-status-secret" onClick={handleChefSubmitUnlockTap} aria-label="主厨操作入口"><small>{kitchenOpen ? "绿灯 · 朋友可见" : "红灯 · 朋友可见"}</small><strong>{kitchenStatusSaving ? "正在保存…" : kitchenOpen ? "厨房今日营业" : "厨房今天休息"}</strong></button><button type="button" className="kitchen-status-action" onClick={() => void toggleKitchenStatus()} disabled={kitchenStatusSaving}>{kitchenOpen ? "关闭" : "开启"}</button></div>{(["accepting", "shopping", "cooking", "serving"] as ChefView[]).includes(chefView) && <button className="refresh-button" onClick={() => loadOrders()} disabled={loadingOrders}>{loadingOrders ? "刷新中…" : "刷新订单"}</button>}</div>
          </div>
          <div className="chef-workflow" role="tablist" aria-label="主厨工作流程">
            <button className={chefView === "accepting" ? "active" : ""} onClick={() => setChefView("accepting")}><i>01</i><span><b>接单</b><small>{acceptingOrders.length} 份待确认 · 编排宴席</small></span></button>
            <button className={chefView === "shopping" ? "active" : ""} onClick={() => setChefView("shopping")}><i>02</i><span><b>订单和采购</b><small>{shoppingList.length} 项要买 · {shoppingDoneCount} 项完成</small></span></button>
            <button className={chefView === "cooking" ? "active" : ""} onClick={() => setChefView("cooking")}><i>03</i><span><b>制作</b><small>{productionOrders.length} 场进行中 · {cookingRecipeCount} 道菜</small></span></button>
            <button className={chefView === "serving" ? "active" : ""} onClick={() => setChefView("serving")}><i>04</i><span><b>开饭</b><small>{servingReadyOrders.length} 场待通知 · {pendingArchiveOrders.length} 场待归档</small></span></button>
          </div>
          <div className="chef-secondary-nav" role="tablist" aria-label="主厨其他工具">
            <span>其他工具</span>
            <button className={chefView === "banquet" ? "active" : ""} onClick={() => setChefView("banquet")}>宴席编排 <b>18</b></button>
            <button className={chefView === "menuManager" ? "active" : ""} onClick={() => setChefView("menuManager")}>菜单与菜谱 <b>{dishCatalog.filter((dish) => dish.active !== false).length}</b></button>
            <button className={chefView === "invitations" ? "active" : ""} onClick={() => setChefView("invitations")}>共享饭局 <b>{invites.filter((invite) => invite.active).length}</b></button>
            <button className={chefView === "storyGallery" ? "active" : ""} onClick={() => setChefView("storyGallery")}>首页画廊</button>
            <button className={chefView === "journals" ? "active" : ""} onClick={() => setChefView("journals")}>餐桌日记 <b>{journals.length}</b></button>
            <button className={chefView === "dataTransfer" ? "active" : ""} onClick={() => setChefView("dataTransfer")}>数据迁移</button>
          </div>

          {chefView === "accepting" ? (
            <section className="accepting-workspace" aria-labelledby="accepting-title">
              <section className="workflow-hero panel">
                <div><span>STEP 01 · ORDER INTAKE</span><h2 id="accepting-title">先看清这场饭，再确认接单</h2><p>客人、日期、人数、菜品和忌口集中确认；确认后可直接把这份点单编排成正式宴席菜单。</p></div>
                <div className="workflow-hero-stats"><span><small>待确认</small><strong>{acceptingOrders.length}</strong></span><span><small>下一场</small><strong>{nextMealDate}</strong></span><span><small>预计招待</small><strong>{cookingGuestCount} 人</strong></span><span><small>已点菜品</small><strong>{cookingRecipeCount} 道</strong></span></div>
              </section>
              <section className="dinner-overview panel" aria-labelledby="dinner-overview-title">
                <div className="panel-title">
                  <div><span>DINNER CONTROL</span><h2 id="dinner-overview-title">饭局总览</h2></div>
                  <small>{activeOrders.length} 场已下单 · {invites.filter((invite) => invite.active && !invite.sharedOrderId).length} 场待下单</small>
                </div>
                {activeOrders.length === 0 && invites.filter((invite) => invite.active).length === 0 ? (
                  <div className="dinner-overview-empty"><span>🍽️</span><p>还没有进行中的饭局，请进入“共享饭局”一键生成分享链接。</p></div>
                ) : (
                  <div className="dinner-overview-list">
                    {activeOrders.slice(0, 8).map((order) => <article className="dinner-overview-card" key={order.id}>
                      <div className="dinner-overview-date"><span>{order.mealDate}</span><b>{statusLabel[order.status]}</b></div>
                      <div className="dinner-overview-copy"><div className="dinner-overview-title"><strong>{order.customerName}</strong><em><i aria-hidden="true" />{parseItems(order).length} 道菜</em></div><small>{order.guestCount} 人 · {order.note || "没有额外忌口"}</small><span>{order.dishesUpdatedAt && order.statusUpdatedAt && order.dishesUpdatedAt > order.statusUpdatedAt ? "选菜刚有变化，请重新核对" : "订单、采购、制作与正式菜单都从这里进入"}</span></div>
                      <div className="dinner-overview-actions"><button type="button" onClick={() => { if (order.status === "new") setChefView("accepting"); else if (order.status === "confirmed") setChefView("shopping"); else if (order.status === "shopping" || order.status === "preparing") setChefView("cooking"); else setChefView("serving"); }}>进入当前环节</button><button type="button" className="quiet" onClick={() => composeFromOrder(order.id)}>编排正式菜单</button></div>
                    </article>)}
                    {invites.filter((invite) => invite.active).slice(0, 6).map((invite) => (
                      <article className="dinner-overview-card" key={invite.id}>
                        <div className="dinner-overview-date"><span>{invite.mealDate}</span><b aria-hidden="true">{invite.passcode ? `暗号 ${invite.passcode}` : invite.mode === "shared" ? "多人" : "专属"}</b></div>
                        <div className="dinner-overview-copy"><div className="dinner-overview-title"><strong>{invite.title}</strong><em><i aria-hidden="true" />{invite.sharedOrderId ? "已成单" : "进行中"}</em></div><small>{invite.mode === "shared" && invite.sharedSummary ? `${invite.sharedSummary.guests.length} 位参与 · 已选 ${invite.sharedSummary.aggregate.length} 道菜 / ${invite.sharedSummary.aggregate.reduce((sum, item) => sum + item.quantity, 0)} 份` : invite.mode === "shared" ? "多人共享一张单 · 朋友的选择会同步汇总" : "专属点菜单 · 等待朋友确认"}</small><span>{invite.dishIds.length} 道开放菜品</span></div>
                        <div className="dinner-overview-actions"><button type="button" onClick={() => { setCreatedInvite(invite); setCreatedInviteUrl(`${PUBLIC_SITE_ORIGIN}/invite/${invite.token}`); if (invite.mode === "shared" && !invite.sharedOrderId) setSharedSubmitInviteId(invite.id); setChefView("invitations"); void loadInvites(); }}>管理饭局</button><a href={`/invite/${invite.token}`} target="_blank" rel="noreferrer">预览饭局</a><button type="button" className="quiet" onClick={() => void shareInvite(invite)}>分享</button><button type="button" className="quiet" onClick={() => void generateInviteQr(invite)}>二维码</button></div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
              <section className="accepting-orders panel">
                <div className="panel-title"><div><span>NEW DINNER REQUESTS</span><h2>接单信息汇总</h2></div><small>{acceptingOrders.length} 份等待处理</small></div>
                {loadingOrders && orders.length === 0 ? <div className="empty">正在同步朋友们的点单…</div> : acceptingOrders.length === 0 ? <div className="empty compact"><span>✓</span><strong>目前没有待确认订单</strong><p>新的点单会自动出现在这里；也可以先在下方设计一张备用宴席菜单。</p></div> : <div className="accepting-order-grid">{acceptingOrders.map((order) => <article className="accepting-order-card" key={order.id}><header><div><small>{order.mealDate}</small><h3>{order.customerName} 的饭局</h3><p>{order.guestCount} 人 · 订单 #{order.id.slice(-6).toUpperCase()}</p></div><em>待确认</em></header>{order.note && <blockquote><b>口味 / 忌口</b>{order.note}</blockquote>}<div className="accepting-menu-summary">{parseItems(order).map((item) => <span key={item.dishId}>{parseDishSnapshot(order).find((dish) => dish.dishId === item.dishId)?.name || dishCatalog.find((dish) => dish.id === item.dishId)?.name || "历史菜品"}<b>× {item.quantity}</b></span>)}</div><footer><button type="button" className="quiet" onClick={() => updateOrderStatus(order.id, "cancelled")}>取消饭局</button><button className="quiet" onClick={() => composeFromOrder(order.id)}>先编排宴席菜单</button><button onClick={() => updateOrderStatus(order.id, "confirmed")}>确认接单 →</button></footer></article>)}</div>}
              </section>
              <section className="accepting-banquet-shortcut panel">
                <div>
                  <span>BANQUET COMPOSER · 18 套主题</span>
                  <h3>把点单编成正式宴席菜单</h3>
                  <p>独立工作区支持 18 套家宴模板、自由换字体、一键推送到朋友进度页或导出高清 PNG / JPG / PDF。</p>
                </div>
                <button type="button" className="primary-button" onClick={() => setChefView("banquet")}>打开宴席编排器 <span>→</span></button>
              </section>
            </section>
          ) : chefView === "banquet" ? (
            <section className="banquet-workspace" aria-label="宴席菜单编排">
              {renderBanquetComposer()}
            </section>
          ) : chefView === "cooking" ? (
            <section className="cooking-workspace" aria-labelledby="cooking-workspace-title">
              <section className="cooking-overview panel">
                <div className="cooking-overview-copy"><span>STEP 03 · LIVE COOKING BOARD</span><h2 id="cooking-workspace-title">制作执行台</h2><p>合并备菜、倒排开火时间、单菜计时与完整做法集中在这里，照着顺序做就不会乱。</p></div>
                <div className="cooking-stats"><div><small>计划开饭</small><strong>{serviceTime}</strong></div><div><small>制作中饭局</small><strong>{productionOrders.length}</strong></div><div><small>待处理菜品</small><strong>{new Set(productionOrders.flatMap((order) => productionItemsForOrder(order, dishCatalog).map((item) => item.dishId))).size}<i> 道</i></strong></div><div><small>库存不足</small><strong>{shoppingList.length}<i> 项</i></strong></div></div>
                <div className="cooking-sync-strip"><span>✓ 相同食材自动合并</span><span>✓ 按开饭时间倒排</span><span>✓ 单菜独立计时</span><span>✓ 库存不足提醒</span><span>✓ 步骤进度留在本机</span></div>
              </section>

              {shoppingList.length > 0 && <div className="stock-alert"><span>!</span><div><strong>还有 {shoppingList.length} 项食材未被库存覆盖</strong><p>先去“订单和采购”确认已买齐，再开始集中备菜。</p></div><button onClick={() => setChefView("shopping")}>查看采购清单</button></div>}
              <section className="kitchen-operations-grid">
                <article className="prep-board panel"><div className="panel-title"><div><span>MERGED PREP</span><h2>合并备菜清单</h2></div><small>{prepList.length} 项</small></div>{prepList.length === 0 ? <div className="empty compact"><span>🥬</span><p>订单进入买菜或制作状态后，这里会合并相同食材。</p></div> : <div className="prep-list">{prepList.map((item) => <div key={item.key}><span className={`prep-type ${item.type}`}>{item.type}</span><div><strong>{item.name}</strong><small>{item.action} · 用于 {item.dishes.join("、")}</small></div><b>{formatAmount(item.amount, item.unit)}</b></div>)}</div>}</article>
                <article className="schedule-board panel"><div className="panel-title"><div><span>BACKWARD PLAN</span><h2>倒排烹饪顺序</h2></div><label>开饭时间 <input type="time" value={serviceTime} onChange={(event) => setServiceTime(event.target.value)} /></label></div>{cookingSchedule.length === 0 ? <div className="empty compact"><span>⏱</span><p>有制作中的菜品后，会按烹饪时长自动算出开火时间。</p></div> : <ol className="cooking-schedule">{cookingSchedule.map((item) => <li key={item.key}><time>{item.startTime}</time><span><strong>{item.name}</strong><small>{item.customerName} · 约 {item.minutes} 分钟</small></span><i>开火</i></li>)}</ol>}</article>
              </section>

              {loadingOrders && orders.length === 0 ? <div className="panel cooking-empty">正在同步朋友们的点单…</div> : productionOrders.length === 0 ? <div className="panel cooking-empty"><span>火</span><strong>还没有进入制作阶段的菜</strong><p>订单在“订单和采购”页标记为开始买菜后，就会进入这张制作执行台。</p></div> : productionOrders.map((order) => {
                const productionRevision = order.publishedMenuUpdatedAt || order.dishesUpdatedAt || "order";
                return <article className="cooking-order panel" key={order.id}>
                  <header className="cooking-order-head"><div><span>{order.mealDate}</span><h3>{order.customerName} 的饭局</h3><p>{order.guestCount} 人 · 订单 #{order.id.slice(-6).toUpperCase()}</p></div><em className={`status ${order.status}`}>{statusLabel[order.status]}</em></header>
                  {order.note && <div className="cooking-guest-note"><b>朋友的口味 / 忌口</b><p>{order.note}</p></div>}
                  <div className="cooking-progress"><div>{cookingStages.map((stage, index) => <span className={statusProgressIndex[order.status] >= index ? "done" : ""} key={stage.id}><i>{statusProgressIndex[order.status] > index ? "✓" : index + 1}</i>{stage.label}</span>)}</div><div className="cooking-order-actions">{order.status === "new" && <button onClick={() => updateOrderStatus(order.id, "confirmed")}>确认接单</button>}{order.status === "confirmed" && <button onClick={() => updateOrderStatus(order.id, "shopping")}>开始买菜</button>}{order.status === "shopping" && <button onClick={() => updateOrderStatus(order.id, "preparing")}>开始制作</button>}{order.status === "preparing" && <button className="ready-alert" onClick={() => updateOrderStatus(order.id, "done")}>🔔 通知开饭</button>}<small>点击后先确认要发给朋友的提醒内容</small></div></div>
                  <div className="cooking-dishes">{productionItemsForOrder(order, dishCatalog).map((item, dishIndex) => {
                    const snapshot = item.snapshot;
                    const dish = item.dish;
                    const ingredients = snapshot?.ingredients?.length ? snapshot.ingredients : dish?.ingredients || [];
                    const steps = snapshot?.steps?.length ? snapshot.steps : dish?.steps || [];
                    // 每道菜严格按菜谱记录的原始分量制作，不按订单人数放大或缩小。
                    const checkPrefix = `${order.id}:${productionRevision}:${item.dishId}`;
                    const completedSteps = steps.filter((_, index) => cookingChecks[`${checkPrefix}:${index}`]).length;
                    const schedule = cookingSchedule.find((entry) => entry.key === checkPrefix);
                    const timerDeadline = dishTimers[checkPrefix];
                    const timerRemaining = timerDeadline ? timerDeadline - timerNow : 0;
                    return <section className="cooking-dish-card" key={`${order.id}-${item.dishId}`}>
                      <div className="cooking-dish-head"><span>{String(dishIndex + 1).padStart(2, "0")}</span><div><h4>{snapshot?.name || dish?.name || "历史菜品"}</h4><p>{parsePublishedMenu(order) ? "正式菜单 · 按菜谱原始分量" : `${item.quantity} 份 · 按菜谱原始分量`} · 约 {snapshot?.minutes || dish?.minutes || 30} 分钟</p></div><strong>{completedSteps}/{steps.length || 0} 步</strong></div>
                      {(snapshot?.recipeSummary || dish?.recipeSummary) && <p className="cooking-recipe-summary">{snapshot?.recipeSummary || dish?.recipeSummary}</p>}
                      <div className={`dish-timer${timerDeadline ? timerRemaining <= 0 ? " finished" : " running" : ""}`}><div><small>{schedule ? `建议 ${schedule.startTime} 开火` : "单菜计时器"}</small><strong>{timerDeadline ? timerRemaining > 0 ? formatCountdown(timerRemaining) : "时间到" : `${snapshot?.minutes || dish?.minutes || 30}:00`}</strong></div>{timerDeadline ? <button onClick={() => stopDishTimer(checkPrefix)}>{timerRemaining > 0 ? "停止计时" : "关闭提醒"}</button> : <button onClick={() => startDishTimer(checkPrefix, snapshot?.minutes || dish?.minutes || 30)}>开始计时</button>}</div>
                      <div className="cooking-recipe-grid"><section><div className="cooking-section-title"><b>本单用料</b><small>菜谱原始分量</small></div>{ingredients.length ? <ul>{ingredients.map((ingredient) => <li key={`${item.dishId}-${ingredient.name}-${ingredient.unit}`}><span>{ingredient.name}</span><strong>{formatAmount(ingredient.amount, ingredient.unit)}</strong></li>)}</ul> : <p className="cooking-missing">暂时没有记录用料。</p>}</section><section><div className="cooking-section-title"><b>具体做法</b><small>做完可勾选</small></div>{steps.length ? <ol>{steps.map((step, index) => { const checkKey = `${checkPrefix}:${index}`; return <li className={cookingChecks[checkKey] ? "checked" : ""} key={checkKey}><label><input type="checkbox" checked={Boolean(cookingChecks[checkKey])} onChange={(event) => setCookingStepChecked(checkKey, event.target.checked)} /><i>{index + 1}</i><span>{step}</span></label></li>; })}</ol> : <p className="cooking-missing">这道菜还没有记录步骤，可在“菜单管理”中补充。</p>}</section></div>
                      <footer>{(snapshot?.difficulty || dish?.difficulty) && <span>难度：{snapshot?.difficulty || dish?.difficulty}</span>}{(snapshot?.source || dish?.source) && <span>来源：{snapshot?.source || dish?.source}</span>}{dish?.gallery?.length ? <span>{dish.gallery.length} 张过程图可参考</span> : null}</footer>
                    </section>;
                  })}</div>
                </article>;
              })}
            </section>
          ) : chefView === "shopping" ? (
            <>
              <div className="stats-row">
                <div><small>已接单饭局</small><strong>{shoppingOrders.length}</strong><span>等待买菜 / 制作</span></div>
                <div><small>采购项目</small><strong>{shoppingList.length}</strong><span>库存抵扣后</span></div>
                <div><small>已买齐</small><strong>{shoppingDoneCount}</strong><span>还差 {Math.max(0, shoppingList.length - shoppingDoneCount)} 项</span></div>
              </div>

              <div className="chef-grid">
                <div className="orders-panel panel">
                  <div className="panel-title"><div><span>STEP 02 · ORDERS</span><h2>订单和采购提醒</h2></div><small>{shoppingOrders.length} 场待准备</small></div>
                  <div className="order-update-tip"><span aria-hidden="true">🧺</span><p><strong>先核对饭局，再照清单采购</strong>家中库存会自动抵扣；买齐后可直接把订单推进到制作页。</p></div>
                  {loadingOrders && orders.length === 0 ? <div className="empty">正在同步订单…</div> : shoppingOrders.length === 0 ? <div className="empty compact"><span>✓</span><strong>当前没有待采购饭局</strong><p>在接单页确认订单后，这里会自动生成采购提醒。</p></div> : <div className="order-list">{shoppingOrders.map((order) => renderOrderCard(order, false, true))}</div>}
                </div>

                <aside className="shopping-panel panel">
                  <div className="panel-title"><div><span>自动汇总</span><h2>采购清单</h2></div><div className="shopping-head-actions"><button className="shopping-reset" onClick={() => { const next = !pantryOpen; setPantryOpen(next); if (next) window.requestAnimationFrame(() => pantryBoxRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })); }}>家中库存</button><button className="shopping-reset" onClick={shareShoppingList}>复制 / 分享</button><button className="shopping-reset" onClick={resetShoppingChecks}>重新开始</button></div></div>
                  <label className="shopping-scope">查看范围<select value={shoppingScope} onChange={(event) => setShoppingScope(event.target.value)}><option value="all">全部进行中饭局</option>{Array.from(new Set(activeOrders.map((order) => order.mealDate))).sort().map((date) => <option key={date} value={`date:${date}`}>{date} 全部饭局</option>)}{activeOrders.map((order) => <option key={order.id} value={`order:${order.id}`}>{order.mealDate} · {order.customerName}</option>)}</select></label>
                  {shoppingList.length === 0 ? <div className="empty compact"><span>🧺</span><p>有新订单后，会自动拆解并合并食材用量。</p></div> : (
                    <div className="shopping-list">
                      {["菜市场 / 生鲜区", "调味品区", "超市其他区"].map((location) => {
                        const items = shoppingList.filter((item) => item.location === location);
                        if (!items.length) return null;
                        const byDish = new Map<string, typeof items>();
                        items.forEach((item) => byDish.set(item.dishName, [...(byDish.get(item.dishName) || []), item]));
                        return <div className="shopping-group" key={location}><h3>{location}</h3>{Array.from(byDish.entries()).map(([dishName, dishItems]) => <section className="shopping-subgroup" key={dishName}><h4>{dishName}</h4>{dishItems.map((item) => <label key={item.itemKey}><input type="checkbox" checked={Boolean(shoppingChecks[item.itemKey])} onChange={(event) => void setShoppingChecked(item.itemKey, event.target.checked)} /><span>{item.name}{item.stockUsed > 0 && <small>已扣家中 {formatAmount(item.stockUsed, item.unit)}</small>}</span><strong>{formatAmount(item.amount, item.unit)}</strong></label>)}</section>)}</div>;
                      })}
                    </div>
                  )}
                  <div className="shopping-tip">每道菜按菜谱原始分量列出，并自动抵扣家中库存；仍显示在清单中的项目，就是需要补买的数量。</div>
                  {pantryOpen && <div ref={pantryBoxRef} className="pantry-box"><div className="pantry-heading"><div><strong>家中库存</strong><small>kg / g、L / ml 会自动换算；可直接在行内盘点或登记消耗</small></div><span>{pantryItems.length} 项</span></div><form onSubmit={submitPantryItem}><input name="name" required placeholder="食材名称" /><input name="amount" required type="number" min="0.1" step="0.1" placeholder="数量" /><input name="unit" required placeholder="单位，如 kg / g" /><select name="type" defaultValue="其他"><option>生鲜</option><option>蔬菜</option><option>调料</option><option>其他</option></select><button>加入库存</button></form>{pantryItems.length > 0 && <div className="pantry-list">{pantryItems.map((item) => {
                    const editingThis = pantryEditDraft?.id === item.id;
                    return <div className={`pantry-item-row${editingThis ? " is-editing" : ""}`} key={item.id}>
                      <div className="pantry-item-main">
                        <span><strong>{item.name}</strong><small>{item.type}</small></span>
                        <b>{formatAmount(item.amount, item.unit)}</b>
                        <span className="pantry-actions">
                          <button type="button" onClick={() => openPantryEdit(item, "set")}>盘点修改</button>
                          <button type="button" onClick={() => openPantryEdit(item, "consume")}>登记消耗</button>
                          <button type="button" onClick={() => void deletePantryItem(item)} aria-label={`删除库存${item.name}`}>×</button>
                        </span>
                      </div>
                      {editingThis && pantryEditDraft && (
                        <form className="pantry-inline-editor" onSubmit={(event) => { event.preventDefault(); void submitPantryEdit(item); }}>
                          <span>{pantryEditDraft.action === "consume" ? `实际消耗（${item.unit}）` : `盘点新库存（${item.unit}）`}</span>
                          <input
                            type="number"
                            min={pantryEditDraft.action === "consume" ? "0.1" : "0"}
                            step="0.1"
                            autoFocus
                            required
                            value={pantryEditDraft.amount}
                            onChange={(event) => setPantryEditDraft((current) => current ? { ...current, amount: event.target.value } : current)}
                            placeholder={pantryEditDraft.action === "consume" ? "输入消耗量" : String(item.amount)}
                          />
                          <button type="submit" disabled={pantrySaving}>{pantrySaving ? "保存中…" : "确认"}</button>
                          <button type="button" className="quiet" disabled={pantrySaving} onClick={() => setPantryEditDraft(null)}>取消</button>
                        </form>
                      )}
                    </div>;
                  })}</div>}</div>}
                </aside>
              </div>
            </>
          ) : chefView === "menuManager" ? (
            <>
              <section className="smart-import panel" aria-labelledby="smart-import-title">
                <div className="smart-import-heading">
                  <div className="smart-import-icon" aria-hidden="true">识</div>
                  <div><span>QWEN VISION RECIPE</span><h2 id="smart-import-title">智能菜谱录入 · 截图版</h2><p>通义千问读取书页、截图、步骤照片或零散文字，自动推理整理并直接填入下方菜谱栏。</p></div>
                </div>
                <div className="smart-import-body">
                  <div className="smart-import-grid">
                    <div className="screenshot-import">
                      <ImageDropField className={recipeScreenshots.length ? "recipe-upload has-files" : "recipe-upload"} multiple maximumFiles={4} maximumTotalBytes={14 * 1024 * 1024} onChange={selectRecipeScreenshots} onNotice={setNotice}>
                        <span>＋</span><strong>{recipeScreenshots.length ? "重新选择或拖入菜谱截图" : "点击选择，或把菜谱截图拖到这里"}</strong><small>最多 4 张；建议同时拍清菜名、材料和全部步骤</small>
                      </ImageDropField>
                      {recipeScreenshots.length > 0 && <div className="screenshot-previews">{recipeScreenshots.map((screenshot, index) => <figure key={screenshot.id}><div className="screenshot-frame"><img src={screenshot.preview} alt={`菜谱截图 ${index + 1}`} style={{ transform: `rotate(${screenshot.rotation}deg)` }} /><figcaption>{index + 1}</figcaption></div><div className="screenshot-meta"><span title={screenshot.file.name}>{screenshot.file.name}</span><div><button type="button" onClick={() => rotateRecipeScreenshot(screenshot.id)} aria-label={`顺时针旋转第 ${index + 1} 张截图`}>↻ 旋转</button><button type="button" onClick={() => removeRecipeScreenshot(screenshot.id)} aria-label={`移除第 ${index + 1} 张截图`}>移除</button></div></div></figure>)}</div>}
                    </div>
                    <div className="import-or"><span>或</span></div>
                    <label className="recipe-text-import"><span>粘贴菜谱文字</span><textarea value={recipeImportText} onChange={(event) => { setRecipeImportText(event.target.value); setRecipeDraft(null); }} placeholder={'例如：\n大虾烧白菜\n食材：大虾 250g、白菜 500g……\n步骤：1. 处理大虾……'} /><small>没有截图时也能自动拆解；有截图时可补充模糊内容</small></label>
                  </div>
                  <div className="smart-import-actions">
                    <p>方向不对时先点“旋转”。识别结果只填入草稿，不会自动发布。</p>
                    <button type="button" onClick={analyzeRecipe} disabled={recipeImporting}>{recipeImporting ? "通义千问正在读图…" : "分析截图并生成菜谱"}<span>→</span></button>
                  </div>
                  <div className="recipe-preferences"><label><span>让它学会我的做菜习惯</span><textarea value={recipePreferences} onChange={(event) => setRecipePreferences(event.target.value)} placeholder="例如：默认少油少盐；香菜单独放；家里常用生抽而不是味极鲜；一勺按 15ml 计算。" /></label><button type="button" onClick={saveRecipePreferences}>保存习惯</button></div>
                  {recipeDraft && <div className="import-result import-result-compact" role="status"><div className="import-result-head"><div><strong>✓ 已自动填入下方菜谱栏：“{recipeDraft.name}”</strong><span>{recipeDraft.ingredients.length} 种食材 · {recipeDraft.steps.length} 个步骤 · {recipeDraft.difficulty} · {recipeEngine}</span></div><button type="button" className="quiet" onClick={() => dishFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>前往下方编辑 ↓</button></div>{Boolean(recipeDraft.confidenceNotes.length || recipeDraft.missingChecks?.length) && <p className="recipe-check-note">请核对：{[...recipeDraft.confidenceNotes, ...(recipeDraft.missingChecks || [])].join("；")}</p>}{Boolean(recipeDraft.substitutions?.length) && <div className="substitution-chips">{recipeDraft.substitutions!.map((item) => <span key={item.ingredient}>{item.ingredient} 可换 {item.alternatives.join(" / ")}</span>)}</div>}</div>}
                </div>
              </section>

              <section className="bulk-recipe-import panel" aria-labelledby="bulk-recipe-import-title" hidden aria-hidden="true" style={{ display: "none" }}>
                <div className="bulk-import-heading">
                  <div><span>RECIPE LIBRARY IMPORT</span><h2 id="bulk-recipe-import-title">批量导入菜谱库</h2><p>把整理好的 JSON 菜谱一次合并进服务器菜谱库；先预览，再确认导入。</p></div>
                  <em>自动备份 · 失败回滚</em>
                </div>
                <div className="bulk-import-body">
                  <label className={bulkRecipeFile ? "bulk-import-picker selected" : "bulk-import-picker"}>
                    <input type="file" accept=".json,application/json" onChange={selectBulkRecipeFile} />
                    <span>{bulkRecipeLoading === "preview" ? "…" : "JSON"}</span>
                    <div><strong>{bulkRecipeLoading === "preview" ? "正在检查菜谱文件…" : bulkRecipeFile?.name || "选择菜谱 JSON 文件"}</strong><small>最多 2MB、500 道菜；文件需要包含 recipes 列表</small></div>
                    <b>{bulkRecipeFile ? "重新选择" : "选择文件"}</b>
                  </label>
                  {bulkRecipePreview && <div className="bulk-import-preview">
                    <div className="bulk-import-stats"><article><small>文件内菜谱</small><strong>{bulkRecipePreview.total}</strong><span>道</span></article><article className="insert"><small>将新增</small><strong>{bulkRecipePreview.toInsert}</strong><span>道</span></article><article className="update"><small>将更新</small><strong>{bulkRecipePreview.toUpdate}</strong><span>道</span></article></div>
                    <div className="bulk-import-details"><p><b>涉及分类</b>{bulkRecipePreview.categories.join("、")}</p><p><b>部分菜名</b>{bulkRecipePreview.sampleNames.join("、")}{bulkRecipePreview.total > bulkRecipePreview.sampleNames.length ? "……" : ""}</p></div>
                    <div className="bulk-import-confirm"><p><strong>合并规则</strong><span>同名菜更新配方和步骤，但保留原有照片、上架状态和推荐设置；新菜直接加入菜单。确认前会把数据库备份到服务器的 import-backups 文件夹。</span></p><button type="button" onClick={confirmBulkRecipeImport} disabled={bulkRecipeLoading !== null || Boolean(bulkRecipeResult)}>{bulkRecipeLoading === "import" ? "正在备份并导入…" : bulkRecipeResult ? "本文件已导入" : `确认合并导入 ${bulkRecipePreview.total} 道菜`}</button></div>
                  </div>}
                  {bulkRecipeResult && <div className="bulk-import-success" role="status"><span>✓</span><div><strong>批量导入完成</strong><p>新增 {bulkRecipeResult.inserted} 道、更新 {bulkRecipeResult.updated} 道；当前菜谱库共 {bulkRecipeResult.totalDishes} 道。</p><small>安全备份：{bulkRecipeResult.backupFile}</small></div></div>}
                </div>
              </section>

              <DietaryTagNormalizer onApplied={() => void loadDishes()} onNotice={setNotice} />
              <section className="category-manager panel">
                <div className="panel-title"><div><span>MENU TYPES</span><h2>菜品类型管理</h2></div><small>新增 · 改名 · 排序 · 删除</small></div>
                <div className="category-manager-body"><form onSubmit={addCategory}><input className="category-new-emoji" name="emoji" maxLength={16} placeholder="Emoji" aria-label="新分类 Emoji" /><input name="name" maxLength={30} required placeholder="新增类型，例如：烧烤" /><button>＋ 添加类型</button></form><p className="category-emoji-help">每个大类都可以填一个 Emoji；删除大类只会把其中菜品移到“未分类”，不会删除菜谱。</p><div className="category-manager-list">{managedCategories.map((category, index) => <div key={category.id}><label className="category-emoji-editor"><span>图标</span><input key={`${category.id}-${category.emoji}`} defaultValue={category.emoji || ""} maxLength={16} placeholder={categoryEmoji[category.name] || "•"} aria-label={`${category.name}的 Emoji 图标`} onBlur={(event) => updateCategoryEmoji(category, event.currentTarget.value)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></label><span>{category.name}<small>{customDishes.filter((dish) => dish.category === category.name).length} 道</small></span><div><button type="button" onClick={() => moveCategory(category, -1)} disabled={index === 0} aria-label={`上移${category.name}`}>↑</button><button type="button" onClick={() => moveCategory(category, 1)} disabled={index === managedCategories.length - 1} aria-label={`下移${category.name}`}>↓</button><button type="button" onClick={() => renameCategory(category)}>改名</button><button type="button" className="danger" onClick={() => deleteCategory(category)} disabled={category.name === "未分类"}>{category.name === "未分类" ? "保留" : "删除"}</button></div></div>)}</div></div>
              </section>

              {orderedFeaturedRecipes.length > 0 && (
                <section className="featured-order-manager panel">
                  <div className="panel-title">
                    <div><span>FEATURED ORDER</span><h2>主厨推荐排序（{orderedFeaturedRecipes.length} 道）</h2></div>
                    <small>{featuredOrderSaving ? "保存中…" : "独立于分类顺序 · 第 1 位显示为 TOP 1 大图"}</small>
                  </div>
                  <div className="featured-order-list">
                    {orderedFeaturedRecipes.map((dish, index) => (
                      <div className={`featured-order-row${index === 0 ? " is-top" : ""}`} key={dish.id}>
                        <span className="featured-order-rank">{index === 0 ? "TOP 1 大图" : `#${index + 1}`}</span>
                        <div className="featured-order-name">
                          <strong>{dish.name}</strong>
                          <small>{dish.category}</small>
                        </div>
                        <div className="featured-order-actions">
                          <button type="button" disabled={index === 0 || featuredOrderSaving} onClick={() => void reorderFeaturedDish(dish.id, "top")}>置顶</button>
                          <button type="button" disabled={index === 0 || featuredOrderSaving} onClick={() => void reorderFeaturedDish(dish.id, "up")} aria-label={`上移${dish.name}`}>↑</button>
                          <button type="button" disabled={index === orderedFeaturedRecipes.length - 1 || featuredOrderSaving} onClick={() => void reorderFeaturedDish(dish.id, "down")} aria-label={`下移${dish.name}`}>↓</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <div className="manager-grid">
              <section className="managed-menu panel" aria-labelledby="recipe-library-title">
                <div className="recipe-library-head">
                  <div><span>YOUR RECIPE LIBRARY</span><h2 id="recipe-library-title">我的完整菜谱库</h2><p>搜索或筛选后直接上下滑动，全部菜谱会以瀑布流连续展开。</p></div>
                  <button type="button" onClick={startNewDish}>＋ 新建菜品</button>
                </div>
                <div className="recipe-library-overview">
                  <article><small>全部菜谱</small><strong>{customDishes.length}</strong></article>
                  <article><small>正常供应</small><strong>{activeRecipeCount}</strong></article>
                  <article><small>主厨推荐</small><strong>{featuredRecipeCount}</strong></article>
                  <p>推荐、售罄、暂停和归档都能在每张卡片的“状态与归档”中调整。</p>
                </div>
                <div className="recipe-library-toolbar">
                  <label className="recipe-library-search"><span aria-hidden="true">⌕</span><input type="search" value={recipeLibraryQuery} onChange={(event) => { setRecipeLibraryQuery(event.target.value); setDishSortMode(false); }} placeholder="搜索菜名、口味、来源…" aria-label="搜索菜谱库" /></label>
                  <select value={recipeLibraryCategory} onChange={(event) => { setRecipeLibraryCategory(event.target.value); setDishSortMode(false); }} aria-label="按菜品分类筛选"><option>全部分类</option>{recipeLibraryCategories.map((category) => <option key={category}>{category}</option>)}</select>
                  <select value={recipeLibraryStatus} onChange={(event) => { setRecipeLibraryStatus(event.target.value); setDishSortMode(false); }} aria-label="按菜品状态筛选"><option>全部状态</option><option>正常供应</option><option>主厨推荐</option><option>本期暂停</option><option>已售罄</option><option>已归档</option></select>
                  <button type="button" className={dishSortMode ? "recipe-sort-toggle active" : "recipe-sort-toggle"} disabled={!canSortFilteredRecipes} onClick={() => setDishSortMode((value) => !value)}>{dishSortMode ? "完成排序" : "菜品排序"}</button>
                  <span>找到 <strong>{filteredRecipeLibrary.length}</strong> 道<small>{canSortFilteredRecipes ? "可按当前大类调整前后" : "选择一个大类后可排序"}</small></span>
                </div>
                {dishSortMode && <div className="recipe-sort-note"><span>↕</span><p><strong>正在整理“{recipeLibraryCategory}”</strong>朋友端会同步使用这里的顺序；归档菜品固定放在末尾。</p></div>}
                <div className="recipe-bulk-category-bar">
                  <label><input type="checkbox" checked={allFilteredRecipesSelected} onChange={toggleAllFilteredRecipes} disabled={filteredRecipeLibrary.length === 0} /><span>选择当前筛选的 {filteredRecipeLibrary.length} 道</span></label>
                  <strong>已选 {selectedRecipeIds.length} 道</strong>
                  <select value={bulkCategoryTarget} onChange={(event) => setBulkCategoryTarget(event.target.value)} aria-label="批量加入菜品大类"><option value="">选择目标大类…</option>{recipeLibraryCategories.map((category) => <option value={category} key={`bulk-${category}`}>{category}</option>)}</select>
                  <button type="button" onClick={moveSelectedRecipesToCategory} disabled={!selectedRecipeIds.length || !bulkCategoryTarget || bulkCategorySaving}>{bulkCategorySaving ? "正在整理…" : "批量加入大类"}</button>
                  {selectedRecipeIds.length > 0 && <button type="button" className="clear" onClick={() => setSelectedRecipeIds([])}>取消选择</button>}
                </div>
                {customDishes.length === 0 ? <div className="empty compact"><span>🥢</span><strong>还没有自定义菜式</strong><p>点击“新建菜品”，第一道菜就会出现在朋友的菜单上。</p></div> : filteredRecipeLibrary.length === 0 ? <div className="empty compact library-empty"><span>⌕</span><strong>没有符合条件的菜</strong><p>换一个关键词或筛选条件再找找。</p><button type="button" onClick={() => { setRecipeLibraryQuery(""); setRecipeLibraryCategory("全部分类"); setRecipeLibraryStatus("全部状态"); }}>清除筛选</button></div> : (
                  <>
                    <div className="managed-dish-scroll" aria-label="连续滚动菜谱瀑布流">
                      <div className="managed-dish-list managed-dish-waterfall">
                        {filteredRecipeLibrary.map((dish) => (
                        <article className={`${!dish.active ? "managed-dish inactive" : "managed-dish"}${dish.soldOut ? " sold-out" : ""}${selectedRecipeIdSet.has(dish.id) ? " selected" : ""}`} key={dish.id}>
                          <label className="managed-select"><input type="checkbox" checked={selectedRecipeIdSet.has(dish.id)} onChange={() => toggleRecipeSelection(dish.id)} aria-label={`选择${dish.name}`} /><span>选择</span></label>
                          <div className="managed-thumb">{dish.imageUrl ? <img src={dishThumbnailUrl(dish.imageUrl)} loading="lazy" decoding="async" style={dishImageStyle(dish.imagePosition)} alt="" /> : <span>🍽️</span>}</div>
                          <div className="managed-copy">
                            <div><strong>{dish.name}</strong><em>{!dish.active ? "已归档" : dish.soldOut ? "已售罄" : dish.available === false ? "本期暂停" : dish.featured ? "主厨推荐" : "已上架"}</em></div>
                            <p>{dish.category} · {dish.flavor}</p>
                            {dish.slogan && <small className="managed-slogan">“{dish.slogan}”</small>}
                            <small>{dish.ingredients.length} 种食材 · {dish.steps?.length || 0} 个步骤 · {dish.baseServings || 4} 人基础份</small>
                            <details className="managed-recipe-details"><summary>查看具体做法</summary><div>{dish.recipeSummary && <p>{dish.recipeSummary}</p>}<b>用料</b><ul>{dish.ingredients.map((item, index) => <li key={`${dish.id}-${item.name}-${item.unit}-${index}`}><span>{item.name}</span><strong>{item.amount} {item.unit}</strong></li>)}</ul><b>步骤</b>{dish.steps?.length ? <ol>{dish.steps.map((step, index) => <li key={`${dish.id}-step-${index}`}>{step}</li>)}</ol> : <p>这道菜暂时还没有记录步骤。</p>}{dish.source && <small>来源：{dish.source}</small>}</div></details>
                          </div>
                          {dishSortMode && (dish.active ? (() => { const orderIndex = sortableActiveRecipes.findIndex((item) => item.id === dish.id); return <div className="managed-sort-actions"><button type="button" disabled={orderIndex <= 0} onClick={() => moveDish(dish, "top")}>置顶</button><button type="button" disabled={orderIndex <= 0} onClick={() => moveDish(dish, "up")}>上移</button><span>{orderIndex + 1}</span><button type="button" disabled={orderIndex < 0 || orderIndex >= sortableActiveRecipes.length - 1} onClick={() => moveDish(dish, "down")}>下移</button><button type="button" disabled={orderIndex < 0 || orderIndex >= sortableActiveRecipes.length - 1} onClick={() => moveDish(dish, "bottom")}>置底</button></div>; })() : <div className="managed-sort-archived">已归档 · 自动排在末尾</div>)}
                          <div className={`managed-card-actions${dish.active ? "" : " archived"}`}><button type="button" className="edit" onClick={() => startEditingDish(dish)}>编辑菜谱</button>{dish.active ? <details className="managed-actions-menu"><summary>状态与归档</summary><div className="managed-actions"><button type="button" className={dish.featured ? "active" : ""} onClick={() => setDishFlag(dish, "featured", !dish.featured)}>{dish.featured ? "取消推荐" : "设为推荐"}</button><button type="button" onClick={() => setDishFlag(dish, "soldOut", !dish.soldOut)}>{dish.soldOut ? "恢复供应" : "设为售罄"}</button><button type="button" onClick={() => setDishFlag(dish, "available", dish.available === false)}>{dish.available === false ? "加入本期" : "暂停本期"}</button><button type="button" onClick={() => toggleDish(dish)}>归档菜品</button><button type="button" className="danger" onClick={() => deleteDish(dish)}>永久删除</button></div></details> : <><button type="button" className="restore" onClick={() => toggleDish(dish)}>恢复菜品</button><button type="button" className="danger" onClick={() => deleteDish(dish)}>永久删除</button></>}</div>
                        </article>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </section>
              <form ref={dishFormRef} className="dish-form panel" onSubmit={submitDish}>
                <div className="panel-title"><div><span>{editingDish ? "EDIT DISH" : "NEW DISH"}</span><h2>{editingDish ? `编辑：${editingDish.name}` : "添加一道新菜"}</h2></div>{editingDish ? <button type="button" className="cancel-edit" onClick={cancelEditingDish}>取消编辑</button> : <small>保存后立即上架</small>}</div>
                <div className="dish-form-body">
                  <div className="field-grid">
                    <label><span>菜名 *</span><input name="name" required maxLength={40} placeholder="例如：糖醋小排" /></label>
                    <label className="category-edit-field"><span>菜品类型 *</span><select value={dishCategorySelection} onChange={(event) => { setDishCategorySelection(event.target.value); if (event.target.value !== "__custom__") setCustomDishCategory(""); }} required><option value="">请从已有类型中选择</option>{managedCategories.map((category) => <option value={category.name} key={`dish-form-${category.id}`}>{category.emoji || categoryEmoji[category.name] || "•"} {category.name}</option>)}<option value="__custom__">＋ 自定义新类型</option></select>{dishCategorySelection === "__custom__" && <input value={customDishCategory} onChange={(event) => setCustomDishCategory(event.target.value)} required maxLength={30} placeholder="输入新类型，例如：烧烤" aria-label="自定义菜品类型" />}<input type="hidden" name="category" value={dishCategorySelection === "__custom__" ? customDishCategory : dishCategorySelection} /><small>{dishCategorySelection === "__custom__" ? "保存后，这个新类型会自动加入上方类型管理。" : "只有选择“自定义新类型”后，才可以输入新的类型。"}</small></label>
                    <label><span>口味标签</span><input name="flavor" maxLength={30} placeholder="例如：酸甜 · 不辣" /></label>
                    <label><span>预计烹饪时间</span><div className="input-suffix"><input name="minutes" type="number" min="5" max="360" defaultValue="30" required /><b>分钟</b></div></label>
                    <label><span>原始配方参考几人</span><div className="input-suffix"><input name="baseServings" type="number" min="1" max="20" defaultValue="4" required /><b>人</b></div><small>仅记录菜谱原始分量的参考人数，不会按订单人数调整用料。</small></label>
                    <label><span>菜谱来源</span><input name="source" maxLength={80} placeholder="例如：食遇日记 · 村驴" /></label>
                    <label><span>操作难度</span><select name="difficulty" defaultValue="适中"><option>简单</option><option>适中</option><option>进阶</option></select></label>
                  </div>
                  <input name="substitutions" type="hidden" />
                  <fieldset className="dish-status-fieldset"><legend>菜单状态</legend><div><label><input name="available" type="checkbox" defaultChecked /><span>本期可做</span></label><label><input name="featured" type="checkbox" /><span>主厨推荐</span></label><label><input name="soldOut" type="checkbox" /><span>暂时售罄</span></label></div><small>推荐和售罄会显示在朋友端；归档请在上方菜谱库的“状态与归档”中操作。</small></fieldset>
                  <div className="field-grid tag-field-grid"><label><span>适合季节</span><input name="seasons" maxLength={120} placeholder="春季、夏季、秋冬" /></label><label><span>适合场景</span><input name="occasions" maxLength={120} placeholder="二人晚餐、朋友聚会、生日" /></label><label><span>饮食与过敏提示</span><input name="dietary" maxLength={160} placeholder="不辣、海鲜、含猪肉、含牛羊、素食、低脂、含酒" /></label></div>
                  <div className="ai-copy-field wide-field"><label><span>菜品介绍</span><textarea name="description" maxLength={180} placeholder="简单介绍这道菜的味道、口感和特色…" /></label><button type="button" onClick={() => regenerateDishCopy("description")} disabled={copyGenerating !== null}>{copyGenerating === "description" ? "千问生成中…" : "千问再生成"}</button></div>
                  <div className="ai-copy-field wide-field"><label><span>点菜端 slogan</span><input name="slogan" maxLength={60} placeholder="例如：大人小孩都很难拒绝" /><small>显示在朋友点菜页菜名下方，可以随时改成自己的语气。</small></label><button type="button" onClick={() => regenerateDishCopy("slogan")} disabled={copyGenerating !== null}>{copyGenerating === "slogan" ? "千问生成中…" : "千问再生成"}</button></div>
                  <label className="wide-field"><span>菜谱要点</span><textarea name="recipeSummary" maxLength={240} placeholder="例如：先煎香再焖，最后大火收汁到能挂在食材表面。" /></label>
                  <label className="wide-field"><span>烹饪步骤</span><textarea className="steps-textarea" name="steps" maxLength={12000} placeholder={'每行填写一个步骤，例如：\n1. 大虾剪去虾须，开背去虾线\n2. 白菜切块，小火煸炒至变软'} /></label>

                  <fieldset className="photo-fieldset">
                    <legend>菜品照片</legend>
                    <div className="photo-options">
                      <ImageDropField name="image" className="upload-box" onChange={previewLocalImage} onNotice={setNotice}>
                        <span className="upload-icon">＋</span><strong>点击选择或拖入封面照片</strong><small>JPG、PNG、WebP 或 GIF，最大 6MB</small>
                      </ImageDropField>
                      <div className="or-divider"><span>或</span></div>
                      <label className={`network-photo ${networkPreviewState}`}><span>粘贴网络图片地址</span><input name="imageUrl" type="url" value={networkImageUrl} placeholder="https://example.com/dish.jpg" onChange={(event) => { const value = event.target.value; setNetworkImageUrl(value); if (value.trim()) setNetworkPreviewState("loading"); else { setNetworkPreviewState(""); setImagePreview((current) => current.startsWith("/api/image-preview?") ? "" : current); setAutoCropPending(false); } }} /><small>{networkPreviewState === "loading" ? "正在读取图片并生成实时预览…" : networkPreviewState === "ready" ? "✓ 图片已读取，保存时会裁切并转存到服务器" : networkPreviewState === "error" ? "未能读取这张图片，请检查地址或换一张" : "请使用你有权使用的图片地址，粘贴后会自动预览"}</small></label>
                    </div>
                    <input name="imagePosition" type="hidden" value={serializeImageCrop(imageCrop)} readOnly />
                    <div className="cover-editor">
                      <div className="cover-editor-heading"><div><strong>封面真实裁切</strong><small>{cropMode === "auto" ? "已自动找到画面主体；保存时会按框内画面生成新封面" : cropMode === "manual" ? "已手动调整；保存时会真实裁出框内画面" : cropMode === "saved" ? "正在使用上次保存的取景；重新调整后会生成新封面" : "上传或粘贴图片后自动取景，保存时真正裁切"}</small></div><div><button type="button" onClick={() => applySmartCrop()} disabled={!imagePreview}>自动取景</button><button type="button" className="quiet" onClick={() => updateImageCrop(defaultImageCrop)} disabled={!imagePreview}>居中重置</button></div></div>
                      <div className={`cover-crop-frame ${imagePreview ? "has-image" : ""}`} onPointerDown={startCoverDrag} onPointerMove={moveCoverDrag} onPointerUp={finishCoverDrag} onPointerCancel={finishCoverDrag}>
                        {imagePreview ? <><img className="cover-crop-backdrop" src={imagePreview} alt="" aria-hidden="true" draggable={false} /><img className="cover-crop-image" ref={coverImageRef} src={imagePreview} alt="菜品封面取景预览" draggable={false} style={dishImageStyle(serializeImageCrop(imageCrop))} onLoad={(event) => handleCoverImageLoad(event.currentTarget)} onError={() => void handleCoverImageError()} /></> : <div><span>📷</span><small>{networkPreviewState === "loading" ? "正在读取网络图片…" : networkPreviewState === "error" ? "图片没有加载出来，请换一个地址" : "上传照片后在这里拖动画面"}</small></div>}
                        {imagePreview && <span className="crop-guide" aria-hidden="true" />}
                      </div>
                      <div className="cover-sliders">
                        <label><span>左右焦点</span><input type="range" min="0" max="100" step="1" value={Math.round(imageCrop.x)} onChange={(event) => updateImageCrop({ x: Number(event.target.value) })} /></label>
                        <label><span>上下焦点</span><input type="range" min="0" max="100" step="1" value={Math.round(imageCrop.y)} onChange={(event) => updateImageCrop({ y: Number(event.target.value) })} /></label>
                        <label><span>画面缩放（60%–220%）</span><input type="range" min="0.6" max="2.2" step="0.01" value={imageCrop.zoom} onChange={(event) => updateImageCrop({ zoom: Number(event.target.value) })} /><b>{Math.round(imageCrop.zoom * 100)}%</b></label>
                      </div>
                    </div>
                    <div className="photo-detail-row"><ImageDropField name="galleryImages" className="gallery-upload" multiple maximumFiles={4} onNotice={setNotice}><span>制作过程图</span><strong>点击选择，或把过程照片拖到这里</strong><small>最多 4 张；编辑时重新上传会替换原过程图</small></ImageDropField></div>
                    {editingDish?.gallery && editingDish.gallery.length > 0 && <div className="gallery-strip">{editingDish.gallery.map((photo, index) => <img key={photo} src={photo} alt={`${editingDish.name}制作过程 ${index + 1}`} />)}</div>}
                  </fieldset>

                  <fieldset className="ingredient-fieldset">
                    <div className="fieldset-heading"><div><legend>食材与调料 *</legend><small>按每道菜约 3–4 人份填写，采购清单会自动合并</small></div><button type="button" onClick={() => setIngredientRows((current) => [...current, newIngredientRow()])}>＋ 添加一行</button></div>
                    <div className="ingredient-labels"><span>名称</span><span>数量</span><span>单位</span><span>分类</span><span></span></div>
                    {ingredientRows.map((row) => (
                      <div className="ingredient-row" key={row.rowId}>
                        <input value={row.name} onChange={(event) => updateIngredient(row.rowId, "name", event.target.value)} required placeholder="鸡中翅" aria-label="食材名称" />
                        <input value={row.amount} onChange={(event) => updateIngredient(row.rowId, "amount", event.target.value)} required type="number" min="0.1" step="0.1" aria-label="食材数量" />
                        <input value={row.unit} onChange={(event) => updateIngredient(row.rowId, "unit", event.target.value)} required placeholder="g" aria-label="食材单位" />
                        <select value={row.type} onChange={(event) => updateIngredient(row.rowId, "type", event.target.value)} aria-label="食材分类"><option>生鲜</option><option>蔬菜</option><option>调料</option><option>其他</option></select>
                        <button type="button" aria-label="删除这一行" disabled={ingredientRows.length === 1} onClick={() => setIngredientRows((current) => current.filter((item) => item.rowId !== row.rowId))}>×</button>
                      </div>
                    ))}
                  </fieldset>
                  <button className="primary-button save-dish" disabled={dishSubmitting}>{dishSubmitting ? "正在保存菜品…" : editingDish ? "保存修改" : "保存并上架"}<span>→</span></button>
                </div>
              </form>

              </div>
            </>
          ) : chefView === "serving" ? (
            <section className="serving-workspace" aria-labelledby="serving-title">
              <section className="serving-hero panel"><div><span>STEP 04 · READY TO SERVE</span><h2 id="serving-title">通知开饭，再由你确认归档</h2><p>开饭提醒发出后，饭局仍会留在这里；等今晚真正结束，再确认归档并让朋友下次重新点菜。</p></div><div><strong>{servingOrders.length}</strong><small>场待处理</small></div></section>
              {kitchenHistoryStats.totalDinners > 0 && (
                <section className="kitchen-history-stats panel" aria-label="私厨历史统计">
                  <div className="kitchen-history-numbers">
                    <div><span>PRIVATE KITCHEN LOG</span><h3>私厨小账本</h3><p>已归档的每一顿饭，都会默默记在这里。</p></div>
                    <div className="kitchen-history-metrics">
                      <span><strong>{kitchenHistoryStats.totalDinners}</strong><small>场家宴</small></span>
                      <span><strong>{kitchenHistoryStats.totalGuests}</strong><small>位朋友来吃饭</small></span>
                    </div>
                  </div>
                  {kitchenHistoryStats.topDishes.length > 0 && (
                    <div className="kitchen-history-top">
                      <span>最受欢迎的菜</span>
                      <div>{kitchenHistoryStats.topDishes.map((dish, idx) => <em key={dish.name}><i>{idx + 1}</i>{dish.name}<b>×{dish.count}</b></em>)}</div>
                    </div>
                  )}
                </section>
              )}
              <div className="serving-grid">
                <section className="panel"><div className="panel-title"><div><span>READY & ARCHIVE</span><h2>等待通知与确认归档</h2></div><small>{servingReadyOrders.length} 待通知 · {pendingArchiveOrders.length} 待归档</small></div>{servingOrders.length === 0 ? <div className="empty"><span>🔔</span><strong>暂时没有待处理的饭局</strong><p>制作页点击“开始制作”后，订单会出现在这里。</p></div> : <div className="order-list serving-list">{servingOrders.map((order) => renderOrderCard(order))}</div>}</section>
                <section className="panel"><div className="panel-title"><div><span>RECENTLY ARCHIVED</span><h2>最近归档</h2></div><small>{recentDoneOrders.length} 场</small></div>{recentDoneOrders.length === 0 ? <div className="empty compact"><span>🍽️</span><p>确认归档后的饭局会出现在这里。</p></div> : <div className="order-list archived-list">{recentDoneOrders.map((order) => renderOrderCard(order, true))}</div>}{archivedOrders.length > recentDoneOrders.length && <section className="order-archive"><button type="button" className="order-archive-toggle" onClick={() => setArchiveOpen((value) => !value)} aria-expanded={archiveOpen}><span><b>全部订单归档</b><small>包含已完成和已取消的历史饭局</small></span><strong>{archivedOrders.length} 份 {archiveOpen ? "收起 ↑" : "查看 ↓"}</strong></button>{archiveOpen && <div className="order-list archived-list">{archivedOrders.map((order) => renderOrderCard(order, true))}</div>}</section>}</section>
              </div>
            </section>
          ) : chefView === "storyGallery" ? (
            <StoryGalleryManager dishes={dishCatalog} onNotice={setNotice} />
          ) : chefView === "dataTransfer" ? (
            <DataTransferPanel
              importing={dataImporting}
              onExport={() => void exportAllData()}
              onImport={importAllData}
            />
          ) : chefView === "invitations" ? (
            <section className="invitation-workspace">
              {createdInvite && <section className="invite-created-success panel" role="status">
                <div><span>INVITATION READY</span><strong>共享饭局已经生成，复制下面的链接发给朋友</strong><p>{createdInvite.mode === "shared" ? "同一条链接可以发给这一桌所有朋友，大家会实时看到彼此选了什么。" : "朋友打开这条链接后，就能进入这场饭局的菜单。"}</p></div>
                <div className="invite-link-row"><input value={createdInviteUrl} readOnly aria-label="共享饭局链接" onFocus={(event) => event.currentTarget.select()} /><button type="button" onClick={() => void copyInviteLink(createdInvite)}>复制链接</button></div>
                <div className="invite-created-actions"><button type="button" onClick={() => void shareInvite(createdInvite)}>分享给朋友</button><button type="button" onClick={() => void generateInviteQr(createdInvite)}>生成二维码</button><a href={`/invite/${createdInvite.token}`} target="_blank" rel="noreferrer">打开预览</a><button type="button" className="quiet" onClick={() => setCreatedInvite(null)}>收起</button></div>
              </section>}
              <section className="invite-creator panel">
                <div className="panel-title"><div><span>SHARED DINNER LINK</span><h2>一键生成共享饭局</h2></div><small>自动同步 · 直接分享</small></div>
                <div className="invite-auto-copy"><strong>整张菜单直接复制给朋友</strong><p>无需挑菜、无需设置。系统会自动使用当前所有已上架菜品，并实时跟随主厨端的上架、下架和推荐变化。</p><div><span>✓ 普通点菜页同款界面</span><span>✓ 所有人共用一张单</span><span>✓ 支持链接与二维码</span></div></div>
                <label>饭局日期<input type="date" value={inviteDate} onChange={event => setInviteDate(event.target.value)} required /></label>
                <button type="button" className="primary-button" onClick={() => void createInvite()} disabled={inviteCreating}>{inviteCreating ? "正在生成共享饭局…" : "一键生成共享饭局"}<span>→</span></button>
              </section>

              <div className="invite-list panel">
                <div className="panel-title"><div><span>SHARED DINNERS</span><h2>我的共享饭局</h2></div><small>{invites.length} 场</small></div>
                {invites.length === 0 ? <div className="empty"><span>💌</span><strong>还没有共享饭局</strong><p>点击上方“一键生成共享饭局”，就能得到一条可发给所有朋友的链接。</p></div> : <div className="invite-cards">{invites.map((invite) => <article className={`invite-card theme-${invite.theme}${invite.active ? "" : " inactive"}`} key={invite.id}>
                    <div className="invite-card-head"><span>{invite.mealDate}{invite.passcode ? <strong className="invite-passcode-tag">暗号 {invite.passcode}</strong> : null}</span><em>{invite.mode === "shared" ? "多人共享" : "单人邀请"} · {invite.sharedOrderId ? "已提交成单" : invite.active ? "邀请中" : "已结束"}</em></div>
                    <h3>{invite.title}</h3>{invite.active && <label>饭局日期<input type="date" defaultValue={invite.mealDate} key={invite.mealDate} onBlur={event => { if (event.target.value !== invite.mealDate) void changeInviteDate(invite, event.target.value); }} /></label>}<p>{invite.message || "菜我来做，你只管来。"}</p>
                    {invite.mode === "shared" && invite.sharedSummary ? (
                      <div className="invite-shared-live">
                        <span>{invite.sharedSummary.guests.length} 位参与 · 汇总 {invite.sharedSummary.aggregate.length} 道菜 / {invite.sharedSummary.aggregate.reduce((sum, item) => sum + item.quantity, 0)} 份</span>
                        {invite.sharedSummary.aggregate.length > 0 && (
                          <p>{invite.sharedSummary.aggregate.map((item) => `${dishCatalog.find((dish) => dish.id === item.dishId)?.name || "菜品"} × ${item.quantity}`).join(" · ")}</p>
                        )}
                      </div>
                    ) : (
                      <div className="invite-menu-preview">{invite.dishIds.map((id) => dishCatalog.find((dish) => dish.id === id)?.name).filter(Boolean).join(" · ")}</div>
                    )}
                    <div className="invite-actions">
                      <button onClick={() => shareInvite(invite)}>分享邀请</button>
                      <button onClick={() => void generateInviteQr(invite)}>二维码</button>
                      <a href={`/invite/${invite.token}`} target="_blank" rel="noreferrer">预览饭局</a>
                      {invite.mode === "shared" && invite.active && !invite.sharedOrderId && (
                        <button type="button" className="chef-shared-submit-reveal" onClick={() => {
                          const nextOpen = sharedSubmitInviteId === invite.id ? "" : invite.id;
                          setSharedSubmitInviteId(nextOpen);
                          if (nextOpen) void loadInvites();
                        }}>{sharedSubmitInviteId === invite.id ? "收起管理" : "调菜并提交"}</button>
                      )}
                      {invite.sharedSummary?.orderToken && <a href={`/order/${invite.sharedSummary.orderToken}`} target="_blank" rel="noreferrer">查看进度</a>}
                      <button className="quiet" onClick={() => toggleInvite(invite)}>{invite.active ? "结束邀请" : "重新开放"}</button>
                      <button className="danger" onClick={() => void deleteInvite(invite)}>删除</button>
                    </div>
                    {sharedSubmitInviteId === invite.id && invite.mode === "shared" && invite.active && !invite.sharedOrderId && (() => {
                      const summary = invite.sharedSummary || { guests: [], selections: [], aggregate: [], orderToken: "" };
                      const realGuestCount = summary.guests.filter((g) => g.displayName !== "主厨阿德").length || summary.guests.length || 1;
                      const addableDishes = dishCatalog.filter((dish) => dish.active !== false && dish.available !== false && !dish.soldOut);
                      const selectedAddDishId = chefSharedAddDishId[invite.id] || "";
                      return (
                        <div className="chef-shared-manage-panel">
                          <div className="chef-shared-manage-head">
                            <strong>主厨调菜与提交</strong>
                            <button type="button" className="quiet" onClick={() => void loadInvites()}>刷新最新选菜</button>
                          </div>
                          <div className="chef-shared-add-row">
                            <select
                              aria-label="主厨给这桌加菜"
                              value={selectedAddDishId}
                              onChange={(event) => setChefSharedAddDishId((current) => ({ ...current, [invite.id]: event.target.value }))}
                            >
                              <option value="">从菜谱库给这桌加菜…</option>
                              {addableDishes.map((dish) => (
                                <option key={dish.id} value={dish.id}>{dish.name} · {dish.category}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={!selectedAddDishId || chefSharedBusy}
                              onClick={() => {
                                const existing = summary.aggregate.find((item) => item.dishId === selectedAddDishId)?.quantity || 0;
                                void chefAdjustSharedDish(invite.token, selectedAddDishId, existing + 1, invite.id);
                                setChefSharedAddDishId((current) => ({ ...current, [invite.id]: "" }));
                              }}
                            >＋ 加菜</button>
                          </div>
                          {summary.aggregate.length === 0 ? (
                            <p className="chef-shared-empty-tip">目前还没有菜品，你可以等朋友选菜，或直接从上方加菜。</p>
                          ) : (
                            <div className="chef-shared-dish-list">
                              {summary.aggregate.map((item) => {
                                const dishName = dishCatalog.find((dish) => dish.id === item.dishId)?.name || "已下架菜品";
                                return (
                                  <div className="chef-shared-dish-row" key={item.dishId}>
                                    <span>{dishName}</span>
                                    <div className="chef-shared-dish-controls">
                                      <button type="button" disabled={chefSharedBusy} onClick={() => void chefAdjustSharedDish(invite.token, item.dishId, item.quantity - 1, invite.id)} aria-label={`减少${dishName}`}>−</button>
                                      <b>{item.quantity}</b>
                                      <button type="button" disabled={chefSharedBusy} onClick={() => void chefAdjustSharedDish(invite.token, item.dishId, item.quantity + 1, invite.id)} aria-label={`增加${dishName}`}>＋</button>
                                      <button type="button" className="danger" disabled={chefSharedBusy} onClick={() => void chefAdjustSharedDish(invite.token, item.dishId, 0, invite.id)}>删除</button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          {summary.selections.some((entry) => entry.items.length > 0) && (
                            <div className="chef-shared-guest-breakdown">
                              <small>各朋友明细</small>
                              {summary.selections.filter((entry) => entry.items.length > 0).map((entry) => (
                                <div className="chef-shared-guest-line" key={entry.guestId}>
                                  <strong>{entry.displayName}</strong>
                                  <div>
                                    {entry.items.map((item) => (
                                      <span key={item.dishId}>
                                        {dishCatalog.find((dish) => dish.id === item.dishId)?.name || "菜品"} × {item.quantity}
                                        <button type="button" disabled={chefSharedBusy} onClick={() => void chefRemoveSharedGuestDish(invite.token, entry.guestId, item.dishId, invite.id)} aria-label={`移除${entry.displayName}选的菜`}>×</button>
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                          <form className="chef-shared-submit-form" onSubmit={(event) => void submitSharedInviteMenu(event, invite)}>
                            <strong>提交这桌汇总菜单</strong>
                            <p>确认份数无误后再提交；提交后所有朋友都会自动转入这场饭局的实时进度页。</p>
                            <label>用餐人数<input name="guestCount" type="number" min="1" max="20" defaultValue={String(realGuestCount)} key={`gc-${invite.id}-${realGuestCount}`} required /></label>
                            <label>忌口或补充备注<textarea name="note" maxLength={200} placeholder="例如：有人不吃辣，少放香菜" /></label>
                            <button type="submit" disabled={submitting || !summary.aggregate.length}>{submitting ? "正在提交…" : `确认提交菜单（${summary.aggregate.length} 道菜）`}</button>
                          </form>
                        </div>
                      );
                    })()}
                  </article>)}</div>}
              </div>
            </section>
          ) : (
            <section className="journal-workspace" aria-labelledby="journal-title">
              <section className="journal-hero panel"><div><span>TABLE NOTES · OPTIONAL</span><h2 id="journal-title">餐桌日记，想写的时候再写</h2><p>每场已经通知开饭的饭局都会留在这里。没有必填、没有催促；值得记住的味道和笑话，饭后慢慢补上就好。</p></div><div><strong>{journals.length}</strong><small>篇已经留下</small></div></section>
              {completedOrders.length === 0 ? <div className="empty panel"><span>📖</span><strong>还没有可以记录的饭局</strong><p>订单点击“通知开饭”后，会自动出现在这里。</p></div> : <div className="journal-order-grid">{completedOrders.map((order) => {
                const journal = journals.find((item) => item.orderId === order.id || (!item.orderId && Boolean(order.inviteId) && item.inviteId === order.inviteId));
                const dishNames = parseDishSnapshot(order).map((dish) => dish.name).filter(Boolean);
                return <article className="journal-order-card panel" key={order.id}>
                  <header><div><span>{order.mealDate}</span><h3>{order.customerName}的这一桌</h3><p>{order.guestCount} 人 · {dishNames.length ? dishNames.join(" · ") : `${parseItems(order).length} 道菜`}</p></div><em>{journal ? "已经留下一页" : "想写再写"}</em></header>
                  <form className="journal-form" key={`${order.id}-${journal?.id || "new"}`} onSubmit={(event) => saveJournal(event, order)}>
                    <label><span>这一页叫什么</span><input name="title" defaultValue={journal?.title || `${order.mealDate}的餐桌日记`} maxLength={60} /></label>
                    <label><span>今晚想记住什么</span><textarea name="note" defaultValue={journal?.note || ""} maxLength={800} placeholder="最好吃的一道菜、最好笑的一句话，或者什么都不写也没关系…" /></label>
                    <ImageDropField name="images" className="journal-photo-upload" multiple maximumFiles={6} onNotice={setNotice}><span>餐桌照片</span><strong>点击选择，或把饭局照片拖到这里</strong><small>最多 6 张；新上传会替换原照片</small></ImageDropField>
                    {journal?.imageUrls.length ? <div className="journal-thumbs">{journal.imageUrls.map((url) => <img src={url} alt="饭局记录" key={url} />)}</div> : null}
                    <div className="journal-form-actions"><button type="submit">{journal ? "保存修改" : "留下这一页"}</button>{journal && <button type="button" className="danger" onClick={() => deleteJournal(journal)}>删除日记</button>}</div>
                  </form>
                </article>;
              })}</div>}
            </section>
          )}
        </section>

      <DeleteOrderDialog
        order={orderPendingDelete}
        deleting={orderDeleting}
        onClose={() => setOrderPendingDelete(null)}
        onConfirm={(order) => void deleteArchivedOrder(order)}
      />

      <StatusUpdateDialog
        draft={statusUpdateDraft}
        order={statusUpdateOrder}
        updating={statusUpdating}
        onChangeNote={(note) => setStatusUpdateDraft((current) => current ? { ...current, note } : current)}
        onClose={() => setStatusUpdateDraft(null)}
        onSubmit={() => void submitOrderStatusUpdate()}
      />

      <InviteQrDialog
        invite={qrInvite}
        dataUrl={qrDataUrl}
        generating={qrGenerating}
        sharing={qrSharing}
        onClose={() => setQrInvite(null)}
        onDownload={downloadInviteQr}
        onShare={() => void shareInviteQr()}
      />

      {notice && <div className="toast" role="status">{notice}</div>}
      <footer><span>阿德小厨房 · 私房菜单</span><p>愿每顿饭都有热气，也有惦记。</p><div className="footer-links"><a className="icp-record-link" href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">京ICP备2026071377号-1</a></div></footer>
    </main>
  );
}
