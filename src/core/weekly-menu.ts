import { TARGETS } from './balance';
import { findCalculatorItem } from './calculator';
import { addDaysIso } from './date';
import { DISH_INGREDIENTS, SALE_INGREDIENTS, SEASONAL_INGREDIENTS } from './dish-ingredients';
import { dishCategories, dishSv, svByCategory } from './dishes';
import { createDay, createEntry, MAX_DAYS, nextDayLabelForPlan } from './plan';
import { shortfallOf } from './suggest';
import { MEALS } from './types';
import type { Category, Day, Dish, Ingredient, Meal, Plan, TargetTier } from './types';

// 特売の食材から朝・昼・夕の1週間の献立を組む純粋ロジック（#41）。同じ入力なら必ず同じ献立になる。
//
// 組み方: 昼は主食を兼ねる一皿、夕は主菜のおかずを先に決め、残りの区分を目標の下限まで足していく。
// SV は早見表・料理例の値、目標は balance.ts の TARGETS をそのまま使い、ここでは数値を作らない。

/** 献立の1品。sv は量（×2 など）を掛けた後の値。 */
export interface MenuDish extends Pick<Dish, 'name' | 'sv'> {
  meal: Meal;
  ingredients: Ingredient[];
}

type Recipe = Omit<MenuDish, 'meal'>;

const RECIPES: Recipe[] = Object.entries(DISH_INGREDIENTS).map(([name, ingredients]) => {
  const item = findCalculatorItem(name);
  if (!item) throw new Error(`dish-ingredients.json の「${name}」が早見表にも料理例にも無い`);
  return { name, sv: item.sv, ingredients };
});

function recipe(name: string): Recipe {
  const found = RECIPES.find((r) => r.name === name);
  if (!found) throw new Error(`dish-ingredients.json に「${name}」が無い`);
  return found;
}

// SMALL_RICE と TOAST は主食1つ。だから足したい主食の数が、そのまま杯数・枚数になる。
const SMALL_RICE = recipe('ご飯・小');
const MEDIUM_RICE = recipe('ごはん中盛り1杯');
const TOAST = recipe('トースト(6枚切り）');

const LUNCH_STAPLE_SV = 2;
const SMALL_MAIN_SV = 1;

/** その区分だけに SV を持つ料理（ほかの区分を動かさずに不足を埋められる）。 */
function onlyIn(category: Category): (r: Recipe) => boolean {
  return (r) => dishCategories(r).length === 1 && dishSv(r, category) > 0;
}

const isLunchPlate = (r: Recipe) => dishSv(r, 'shushoku') === LUNCH_STAPLE_SV;
const isDinnerMain = (r: Recipe) => dishSv(r, 'shushoku') === 0 && dishSv(r, 'shusai') > 0;
const isSmallMain = (r: Recipe) => onlyIn('shusai')(r) && dishSv(r, 'shusai') === SMALL_MAIN_SV;

/** 同じ料理を count 杯（枚）出す。 */
function servings(base: Recipe, count: number): Recipe {
  if (count === 1) return base;
  return {
    name: `${base.name}×${count}`,
    sv: Object.fromEntries(svByCategory(base).map(({ category, sv }) => [category, sv * count])),
    ingredients: base.ingredients.map((i) => ({ ...i, amount: i.amount * count })),
  };
}

function riceFor(sv: number): Recipe {
  return sv === dishSv(MEDIUM_RICE, 'shushoku') ? MEDIUM_RICE : servings(SMALL_RICE, sv);
}

/** その食事にその区分が何つ入っているか。meal 省略時は1日分。 */
function totalSv(dishes: MenuDish[], category: Category, meal?: Meal): number {
  return dishes
    .filter((dish) => meal === undefined || dish.meal === meal)
    .reduce((sum, dish) => sum + dishSv(dish, category), 0);
}

/** 得点が最大のものを返す。同点は先に並んでいる方。 */
function best<T>(candidates: T[], score: (candidate: T) => number): T | undefined {
  let top: { candidate: T; score: number } | undefined;
  for (const candidate of candidates) {
    const value = score(candidate);
    if (!top || value > top.score) top = { candidate, score: value };
  }
  return top?.candidate;
}

function timesUsed(dishes: MenuDish[], ingredientName: string): number {
  return dishes.filter((dish) => dish.ingredients.some((i) => i.name === ingredientName)).length;
}

// --- 料理の選びやすさ。特売を使う・飽きない・買い足しを増やさない、の3つの釣り合いを点数で決める。 ---

/** 特売の食材を使う料理への加点。繰り返しの減点より大きくし、週に2回までは出やすくする。 */
const SALE_BONUS = 1;
const REPEAT_PENALTY = 0.6;
/** 特売でも常備品でもない食材を、その週に新しく買い足すことになる1種類あたりの減点。 */
const EXTRA_PURCHASE_PENALTY = 0.7;
/** 直近に出した料理を避ける日数と減点（ほかに候補が無いときだけ選ばれる大きさ）。 */
const RECENT_DAYS = 2;
const RECENT_PENALTY = 5;

const PURCHASED_INGREDIENTS = new Set(Object.values(SALE_INGREDIENTS).flat());

function scoreOf(r: Recipe, sale: ReadonlySet<string>, pastDays: MenuDish[][], today: MenuDish[]): number {
  const usedOn = pastDays.flatMap((day, index) => (day.some((d) => d.name === r.name) ? [index] : []));
  const isRecent = usedOn.some((index) => pastDays.length - index <= RECENT_DAYS);
  const soFar = [...pastDays.flat(), ...today];
  const saleItems = r.ingredients.filter((i) => sale.has(i.name));
  const extraPurchases = r.ingredients.filter(
    (i) => !sale.has(i.name) && PURCHASED_INGREDIENTS.has(i.name) && timesUsed(soFar, i.name) === 0,
  );
  // まだ使っていない特売食材を優先する（使った回数が増えるほど加点を減らす）。
  const freshness = saleItems.reduce((sum, i) => sum + 1 / (1 + timesUsed(soFar, i.name)), 0);
  return (
    (saleItems.length > 0 ? SALE_BONUS : 0) +
    freshness -
    REPEAT_PENALTY * usedOn.length -
    EXTRA_PURCHASE_PENALTY * extraPurchases.length -
    (isRecent ? RECENT_PENALTY : 0)
  );
}

// --- 1日分の組み立て。下の各手順は、前の手順までに入った料理を見て day に足していく。 ---

class DayBuilder {
  readonly dishes: MenuDish[] = [];

  constructor(
    private readonly available: Recipe[],
    private readonly tier: TargetTier,
    private readonly score: (r: Recipe, today: MenuDish[]) => number,
  ) {}

  /** 昼の一皿と夕の主菜。別々に選ぶと、先に選んだ側しだいで目標の上限を超えるので組で選ぶ。 */
  addMainPair(): void {
    // 主食は昼の一皿の量が決まっていて、果物はどちらの料理にも入らないので、確かめるのは残りの3区分。
    const fits = (lunch: Recipe, dinner: Recipe) =>
      (['fukusai', 'shusai', 'milk'] as const).every(
        (c) => dishSv(lunch, c) + dishSv(dinner, c) <= TARGETS[this.tier][c].max,
      );
    const dinners = this.available.filter(isDinnerMain);
    const pairs = this.available
      .filter(isLunchPlate)
      .flatMap((lunch) => dinners.filter((dinner) => fits(lunch, dinner)).map((dinner) => ({ lunch, dinner })));
    const pair = best(
      pairs,
      ({ lunch, dinner }) => this.score(lunch, this.dishes) + this.score(dinner, this.dishes),
    );
    if (!pair) throw new Error(`昼と夕の組が作れない（目標: ${this.tier}）`);
    this.add('lunch', pair.lunch);
    this.add('dinner', pair.dinner);
  }

  /** 主食の残りを朝と夕で分ける。パンの朝は整数枚にして、端数は夕のご飯で受ける。 */
  addStaples(isBreadDay: boolean): void {
    const rest = this.shortage('shushoku');
    const breakfast = isBreadDay ? Math.floor(rest / 2) : rest / 2;
    this.add('breakfast', isBreadDay ? servings(TOAST, breakfast) : riceFor(breakfast));
    this.add('dinner', riceFor(rest - breakfast));
  }

  /** 主菜は朝に1品。上限に達していれば入れず、下限に届かなければ昼・夕にも足す。 */
  addSmallMains(): void {
    for (const meal of MEALS) {
      const isWanted =
        meal === 'breakfast' ? this.room('shusai') >= SMALL_MAIN_SV : this.shortage('shusai') > 0;
      if (isWanted) this.addBest(meal, isSmallMain);
    }
  }

  /** 副菜は、その時点で副菜がいちばん少ない食事へ、下限に届くまで足す。 */
  addSides(): void {
    while (this.shortage('fukusai') > 0) {
      const meal = best([...MEALS], (m) => -totalSv(this.dishes, 'fukusai', m))!;
      this.addBest(meal, (r) => onlyIn('fukusai')(r) && dishSv(r, 'fukusai') <= this.room('fukusai'));
    }
  }

  addMilkAndFruit(): void {
    for (const category of ['milk', 'fruit'] as const) {
      for (const meal of ['breakfast', 'dinner'] as const) {
        if (this.shortage(category) > 0) this.addBest(meal, onlyIn(category));
      }
    }
  }

  private add(meal: Meal, r: Recipe): void {
    this.dishes.push({ ...r, meal });
  }

  /** 条件に合う料理から1品選んで足す。その日にまだ出していない料理を優先する。 */
  private addBest(meal: Meal, matches: (r: Recipe) => boolean): void {
    const candidates = this.available.filter(matches);
    const unused = candidates.filter((r) => !this.dishes.some((d) => d.name === r.name));
    const picked = best(unused.length > 0 ? unused : candidates, (r) => this.score(r, this.dishes));
    if (!picked) throw new Error(`${meal} に足せる料理が無い（目標: ${this.tier}）`);
    this.add(meal, picked);
  }

  private room(category: Category): number {
    return TARGETS[this.tier][category].max - totalSv(this.dishes, category);
  }

  private shortage(category: Category): number {
    return shortfallOf({
      total: totalSv(this.dishes, category),
      range: TARGETS[this.tier][category],
    });
  }
}

/**
 * 選んだ特売食材で MAX_DAYS 日分の献立を組む。1つも選んでいなければ空。
 * 選んだ食材が多すぎると使い切れないことがある（unusedSaleIngredients で確かめられる）。
 */
export function buildWeeklyMenu(selected: readonly string[], tier: TargetTier): MenuDish[][] {
  if (selected.length === 0) return [];
  const sale = new Set(selected);
  const available = RECIPES.filter((r) =>
    r.ingredients.every((i) => sale.has(i.name) || !SEASONAL_INGREDIENTS.includes(i.name)),
  );
  const week: MenuDish[][] = [];
  for (let i = 0; i < MAX_DAYS; i++) {
    const day = new DayBuilder(available, tier, (r, today) => scoreOf(r, sale, week, today));
    day.addMainPair();
    day.addStaples(i % 2 === 1); // ご飯の朝とパンの朝を交互にする
    day.addSmallMains();
    day.addSides();
    day.addMilkAndFruit();
    week.push(day.dishes);
  }
  return week;
}

/** 選んだのに献立へ入らなかった特売食材。 */
export function unusedSaleIngredients(week: MenuDish[][], selected: readonly string[]): string[] {
  return selected.filter((name) => timesUsed(week.flat(), name) === 0);
}

/**
 * 献立を、startDate から1日ずつ並べた plan の日に詰め替える。
 * 日付は利用者が選んだ開始日から決まるので、空いている日を探す newDayDefaults は使わない。
 * 複数の区分を持つ料理は区分ごとの Entry に分け、食材は最初の1件にだけ付ける
 * （全件に付けると買い物リストで重複して足される）。
 * newId は採番の副作用なので、呼び出し側が渡す。
 */
export function weeklyMenuDays(
  week: MenuDish[][],
  { plan, startDate, newId }: { plan: Plan; startDate: string; newId: () => string },
): Day[] {
  return week.reduce<Day[]>((days, dishes, index) => {
    const label = nextDayLabelForPlan({ ...plan, days: [...plan.days, ...days] });
    const day = createDay(newId(), { label, date: addDaysIso(startDate, index) });
    day.entries = dishes.flatMap((dish) =>
      svByCategory(dish).map(({ category, sv }, i) =>
        createEntry(newId(), {
          category,
          sv,
          dishName: dish.name,
          meal: dish.meal,
          ingredients: i === 0 ? dish.ingredients.map((ingredient) => ({ ...ingredient })) : undefined,
        }),
      ),
    );
    return [...days, day];
  }, []);
}
