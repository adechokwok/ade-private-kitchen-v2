import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const int = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));

async function loadTs(relPath) {
  const url = new URL(relPath, import.meta.url);
  try {
    return await import(url.href);
  } catch {
    const ts = (await import("typescript")).default;
    const source = await readFile(url, "utf8");
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
    return await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
  }
}

const domain = await loadTs("../app/kitchen-domain.ts");
const dietary = await loadTs("../app/dietary-tags.ts");
const units = await loadTs("../app/ingredient-units.ts");
const desc = await loadTs("../app/api/recipe-description.ts");
const gallery = await loadTs("../app/story-gallery.ts");
const crop = await loadTs("../app/image-crop.ts");
const fonts = await loadTs("../app/menu-fonts-shared.ts");
const production = await loadTs("../app/production-menu.ts");

test("property: 4-digit dinner passcodes always resolve to valid dates, roundtrip, and reject impossible dates", () => {
  const rng = mulberry32(20261211);
  const todaySamples = ["2026-01-01", "2026-02-28", "2026-06-15", "2026-12-04", "2026-12-31", "2028-02-29"];

  // 500 random 4-digit numeric codes
  for (let i = 0; i < 500; i++) {
    const code = String(int(rng, 0, 9999)).padStart(4, "0");
    const today = pick(rng, todaySamples);
    const parsed = domain.parseDinnerPasscode(code, today);
    if (parsed) {
      assert.equal(parsed.passcode, code);
      assert.equal(domain.validMealDate(parsed.mealDate), true, `invalid date ${parsed.mealDate} from ${code}`);
      assert.equal(domain.passcodeFromMealDate(parsed.mealDate), code);
      const todayMs = Date.parse(`${today}T00:00:00Z`);
      const parsedMs = Date.parse(`${parsed.mealDate}T00:00:00Z`);
      assert.ok(parsedMs >= todayMs - 7 * 86400_000, `${parsed.mealDate} too far before ${today}`);
    }
  }

  // Known impossible dates and malformed strings must always be rejected
  for (const bad of ["", "0", "12", "123", "12345", "0000", "0015", "1301", "0230", "0231", "0431", "0631", "0931", "1131", "abcd", "12-05"]) {
    assert.equal(domain.parseDinnerPasscode(bad, "2026-12-04"), null, `expected null for ${bad}`);
  }
});

test("property: dietary tag normalization and recipe fact-check enforce all canonical invariants", () => {
  const rng = mulberry32(99001);
  const rawPool = [
    ...dietary.STANDARD_DIETARY_TAGS,
    "麻辣", "重辣", "少辣", "免辣", "无辣", "含海鲜", "五花肉", "牛肉", "可素食", "全素", "清淡", "酒香",
    "微辣（可免辣）", "无麸质", "未知标签", "", "   ",
  ];
  const standardOrder = new Map(dietary.STANDARD_DIETARY_TAGS.map((t, i) => [t, i]));

  // 400 random tag sets
  for (let i = 0; i < 400; i++) {
    const len = int(rng, 0, 10);
    const input = Array.from({ length: len }, () => pick(rng, rawPool));
    const normalized = dietary.normalizeDietaryTags(input);

    // Every tag is standard, unique, and in canonical order
    assert.equal(new Set(normalized).size, normalized.length);
    for (let j = 0; j < normalized.length; j++) {
      assert.ok(standardOrder.has(normalized[j]));
      if (j > 0) assert.ok(standardOrder.get(normalized[j - 1]) < standardOrder.get(normalized[j]));
    }
    // Mutually exclusive spice level
    const spiceCount = ["不辣", "微辣", "香辣"].filter((t) => normalized.includes(t)).length;
    assert.ok(spiceCount <= 1, `multiple spice tags: ${normalized.join(",")}`);
    // 素食 never paired with animal protein tags
    if (normalized.includes("素食")) {
      assert.ok(!normalized.includes("海鲜") && !normalized.includes("含猪肉") && !normalized.includes("含牛羊"));
    }
    // Idempotence
    assert.deepEqual(dietary.normalizeDietaryTags(normalized), normalized);
  }

  // Fact-check invariants: beef-only never tagged 含猪肉; pork always tagged 含猪肉; seafood always tagged 海鲜
  const beefNames = ["黑椒牛肉粒", "番茄炖牛腩", "葱爆肥牛", "牛肉末豆腐"];
  for (const name of beefNames) {
    const refined = dietary.refineDietaryTagsWithRecipe(
      ["含猪肉", "素食", "微辣"],
      { name, ingredients: [{ name: "牛肉", type: "生鲜" }, { name: "黑胡椒", type: "调料" }] },
    );
    assert.ok(refined.includes("含牛羊"), `${name} should include 含牛羊`);
    assert.ok(!refined.includes("含猪肉"), `${name} must not falsely include 含猪肉`);
    assert.ok(!refined.includes("素食"), `${name} must not include 素食`);
  }

  const porkNames = ["红烧五花肉", "陈皮排骨", "梅菜扣肉"];
  for (const name of porkNames) {
    const refined = dietary.refineDietaryTagsWithRecipe(
      ["素食", "不辣"],
      { name, ingredients: [{ name: "排骨", type: "生鲜" }] },
    );
    assert.ok(refined.includes("含猪肉"), `${name} should include 含猪肉`);
    assert.ok(!refined.includes("素食"), `${name} must not include 素食`);
  }

  const seafoodNames = ["蒜蓉粉丝基围虾", "香煎三文鱼", "清蒸鲈鱼"];
  for (const name of seafoodNames) {
    const refined = dietary.refineDietaryTagsWithRecipe(
      ["素食"],
      { name, ingredients: [{ name: "大虾", type: "生鲜" }] },
    );
    assert.ok(refined.includes("海鲜"), `${name} should include 海鲜`);
    assert.ok(!refined.includes("素食"), `${name} must not include 素食`);
  }
});

test("property: ingredient unit normalization and display conserve exact mass and volume", () => {
  const rng = mulberry32(424242);
  const massUnits = ["g", "克", "kg", "KG", "千克", "公斤"];
  const volUnits = ["ml", "ML", "毫升", "l", "L", "升"];

  for (let i = 0; i < 300; i++) {
    const amount = Number((rng() * 5000 + 0.1).toFixed(2));
    const u = pick(rng, i % 2 === 0 ? massUnits : volUnits);
    const norm = units.normalizeIngredientAmount(amount, ` ${u} `);
    const disp = units.displayIngredientAmount(norm.amount, norm.unit);
    const back = units.normalizeIngredientAmount(disp.amount, disp.unit);
    assert.equal(back.unit, norm.unit);
    assert.ok(Math.abs(back.amount - norm.amount) < 1e-6, `drift for ${amount}${u}`);
  }
});

test("property: generated dish descriptions never exceed 35 codepoints or end awkwardly", () => {
  const rng = mulberry32(777888);
  const chunks = ["酱汁浓郁，", "外酥里嫩。", "热气腾腾、", "鲜香下饭，", "小火慢炖入味。", "入口即化；", "回甘清爽！"];

  for (let i = 0; i < 300; i++) {
    const count = int(rng, 1, 18);
    const raw = Array.from({ length: count }, () => pick(rng, chunks)).join("");
    const result = desc.limitGeneratedDescription(raw);
    assert.ok(Array.from(result).length <= desc.GENERATED_DESCRIPTION_MAX_LENGTH, `too long: ${result}`);
    assert.ok(!result.includes("…"), `contains ellipsis: ${result}`);
    assert.ok(!result.endsWith("，。"), `awkward ending: ${result}`);
  }
});

test("property: story gallery normalizer blocks unsafe URLs and enforces bounds on arbitrary input", () => {
  const rng = mulberry32(314159);
  const unsafeUrls = [
    "javascript:alert(1)",
    "https://evil.example/x.jpg",
    "http://127.0.0.1/x.jpg",
    "data:image/svg+xml,<svg/>",
    "../secret.jpg",
    "/etc/passwd",
    "",
    "   ",
  ];
  const safeUrls = [
    "/story/hero-plating.jpg",
    "/story/story-wings.jpg",
    "/api/story-gallery/image/abcdef0123456789.jpg",
    "/api/dish-images/test-dish",
  ];
  const isAllowed = (url) =>
    url.startsWith("/story/") ||
    url.startsWith("/api/story-gallery/image/") ||
    url.startsWith("/api/dish-images/") ||
    url.startsWith("/api/dish-gallery/");

  for (const weird of [null, undefined, 0, "bad", [], { heroImage: { url: "javascript:alert(1)" } }]) {
    const out = gallery.normalizeStoryGalleryConfig(weird);
    assert.ok(isAllowed(out.heroImage.url));
    assert.ok(isAllowed(out.chefPortrait.url));
    assert.ok(out.dishDeck.length >= 1 && out.dishDeck.length <= 24);
    assert.ok(out.kitchenDeck.length >= 1 && out.kitchenDeck.length <= 24);
  }

  for (let i = 0; i < 200; i++) {
    const makeList = () => Array.from({ length: int(rng, 0, 35) }, (_, idx) => ({
      id: `item-${idx}`,
      url: rng() < 0.5 ? pick(rng, safeUrls) : pick(rng, unsafeUrls),
    }));
    const out = gallery.normalizeStoryGalleryConfig({
      heroImage: { id: "h", url: rng() < 0.5 ? pick(rng, safeUrls) : pick(rng, unsafeUrls) },
      chefPortrait: { id: "p", url: rng() < 0.5 ? pick(rng, safeUrls) : pick(rng, unsafeUrls) },
      dishDeck: makeList(),
      kitchenDeck: makeList(),
    });
    assert.ok(isAllowed(out.heroImage.url));
    assert.ok(isAllowed(out.chefPortrait.url));
    assert.ok(out.dishDeck.length >= 1 && out.dishDeck.length <= 24);
    assert.ok(out.kitchenDeck.length >= 1 && out.kitchenDeck.length <= 24);
    out.dishDeck.forEach((item) => assert.ok(isAllowed(item.url)));
    out.kitchenDeck.forEach((item) => assert.ok(isAllowed(item.url)));
  }
});

test("property: image crop parsing always clamps coordinates and zoom into safe finite bounds", () => {
  const rng = mulberry32(555111);
  for (let i = 0; i < 300; i++) {
    const raw = `${(rng() * 400 - 150).toFixed(1)}:${(rng() * 400 - 150).toFixed(1)}:${(rng() * 10 - 2).toFixed(2)}`;
    const parsed = crop.parseImageCrop(raw);
    assert.ok(Number.isFinite(parsed.x) && parsed.x >= 0 && parsed.x <= 100);
    assert.ok(Number.isFinite(parsed.y) && parsed.y >= 0 && parsed.y <= 100);
    assert.ok(Number.isFinite(parsed.zoom) && parsed.zoom >= 0.6 && parsed.zoom <= 2.2);
    const roundtrip = crop.parseImageCrop(crop.serializeImageCrop(parsed));
    assert.ok(roundtrip.x >= 0 && roundtrip.x <= 100);
    assert.ok(roundtrip.y >= 0 && roundtrip.y <= 100);
    assert.ok(roundtrip.zoom >= 0.6 && roundtrip.zoom <= 2.2);
  }
  for (const edge of [undefined, "", "center", "top", "bottom", "NaN:NaN:NaN", "bad"]) {
    const parsed = crop.parseImageCrop(edge);
    assert.ok(parsed.x >= 0 && parsed.x <= 100 && parsed.y >= 0 && parsed.y <= 100 && parsed.zoom >= 0.6 && parsed.zoom <= 2.2);
  }
});

test("property: menu font CSS sanitizes font IDs and covers all 18 banquet templates", () => {
  const builtinIds = new Set(["system-serif", ...fonts.BUILTIN_MENU_FONTS.map((f) => f.id)]);
  assert.equal(Object.keys(fonts.TEMPLATE_DEFAULT_FONTS).length, 18);
  for (const [tpl, fontId] of Object.entries(fonts.TEMPLATE_DEFAULT_FONTS)) {
    assert.ok(builtinIds.has(fontId), `template ${tpl} references unknown font ${fontId}`);
  }
  const injected = fonts.menuFontCss([
    { id: 'evil"};body{display:none}', name: "x", style: "x", kind: "custom", fileUrl: "/api/menu-fonts/x/file", format: "truetype" },
  ]);
  assert.ok(!injected.includes("body{display:none}"));
  assert.ok(injected.includes("AdeMenuFont-system-serif"));
});

test("property: procurementKey is permutation-invariant and separates distinct dinners", () => {
  const rng = mulberry32(808080);
  for (let i = 0; i < 200; i++) {
    const ids = Array.from({ length: int(rng, 2, 6) }, (_, k) => `order-${k}-${int(rng, 1, 999)}`);
    const shuffled = [...ids].sort(() => rng() - 0.5);
    const req = int(rng, 10, 5000);
    const stock = int(rng, 0, req);
    assert.equal(
      domain.procurementKey("dish::salt::g", ids, req, stock),
      domain.procurementKey("dish::salt::g", shuffled, req, stock),
    );
    assert.notEqual(
      domain.procurementKey("dish::salt::g", ids, req, stock),
      domain.procurementKey("dish::salt::g", [...ids, "extra-order"], req, stock),
    );
  }
});

test("property: productionItemsForOrder always honors published menu over raw order items", () => {
  const rng = mulberry32(13579);
  const catalog = Array.from({ length: 10 }, (_, i) => ({
    id: `dish-${i}`,
    name: `菜品${i}`,
    category: "热菜",
    baseServings: 4,
    ingredients: [{ name: `食材${i}`, amount: 100, unit: "g", type: "生鲜" }],
    steps: ["翻炒"],
    minutes: 20,
  }));

  for (let i = 0; i < 100; i++) {
    const pubCount = int(rng, 1, 6);
    const pubDishes = Array.from({ length: pubCount }, (_, k) => ({
      name: `正式菜-${i}-${k}`,
      description: "介绍",
      recipeSnapshot: { dishId: `pub-${i}-${k}`, name: `正式菜-${i}-${k}`, baseServings: 4, ingredients: [], steps: [], minutes: 10 },
    }));
    const order = {
      dishes: JSON.stringify([{ dishId: "dish-0", quantity: 1 }]),
      dishSnapshot: JSON.stringify([{ dishId: "dish-0", name: "菜品0", baseServings: 4, ingredients: [], steps: [], minutes: 20 }]),
      publishedMenu: JSON.stringify({ courses: [{ id: "main", dishes: pubDishes }] }),
    };
    const result = production.productionItemsForOrder(order, catalog);
    assert.deepEqual(result.map((item) => item.snapshot.name), pubDishes.map((d) => d.name));
  }
});
