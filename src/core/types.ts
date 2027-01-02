// ドメインの中核型。docs/spec.md §3 / docs/glossary.md と対応する。
// フレームワーク非依存（Astro/React の同居方式 ADR-0002 とは独立）。

/** 食事バランスガイドの5区分（コード名）。表示・集計はこの順序を正準とする。 */
export const CATEGORIES = ['shushoku', 'fukusai', 'shusai', 'milk', 'fruit'] as const;
export type Category = (typeof CATEGORIES)[number];

/** 目標SVの3択（少なめ / 基本形 / 多め）。 */
export const TIERS = ['low', 'basic', 'high'] as const;
export type TargetTier = (typeof TIERS)[number];

/** 迷ったときの目標（基本形）。ツールの初期値・計算ページの初期値・読み物の目安の基準がこれを使う。 */
export const DEFAULT_TIER: TargetTier = 'basic';

/** 食事の区切り（任意）。表示・グルーピングはこの順序を正準とする。 */
export const MEALS = ['breakfast', 'lunch', 'dinner'] as const;
export type Meal = (typeof MEALS)[number];

/** 過不足判定の結果（docs/spec.md 付録 A-3）。 */
export type BalanceStatus = 'under' | 'ok' | 'over';

// v1 では id を持たない（買い物リストは名前×単位で合算し、UI に並べ替え/行内編集が無いため
// 位置 index で足りる）。将来 食材の並べ替え or 行内編集を入れる時は id 付与＋保存データ移行が要る
// （PLAN_VERSION を上げて #6/P4 の移行で吸収する）。
export interface Ingredient {
  name: string;
  amount: number;
  unit: string;
}

/** 1件の献立記録（spec §3 のデータモデル最小単位）。 */
export interface Entry {
  id: string;
  /** 任意。未指定は「食事の区切りなし」。 */
  meal?: Meal;
  category: Category;
  sv: number;
  dishName: string;
  /** 任意。入れた人だけ買い物リストに反映される。 */
  ingredients?: Ingredient[];
  /** 任意。レシピの参考URL（http/https のみ表示リンク化）。#14。 */
  recipeUrl?: string;
}

/**
 * 日の出どころ。plan の中で日は2つの集合に分かれて存在する（アクティブ＝編集中の days ／
 * アーカイブ＝退避した archive）。
 */
export type DaySource = 'active' | 'archive';

export interface Day {
  /**
   * 編集中とアーカイブを通して一意（アーカイブ・復元・完全削除は id だけで1件を指す）。
   * 同期の取り込みと保存データの読み込みでは重なり得るので、core の normalizePlan が付け直す（#92）。
   */
  id: string;
  /**
   * 日の識別名（作成時に "N日目" を自動採番）。ユーザーは編集しない自動値で、表示に使うのは
   * アーカイブ（凍結スナップショット）だけ。編集中の画面（献立/買い物/書き出し）の日番号は
   * 配列位置(index+1)を使うため、label は live 表示には出さない。
   */
  label: string;
  /**
   * 日付（ISO YYYY-MM-DD）。持つ日は表示・並び順・重複判定・カレンダー(#19)・.ics 出力(#11)の
   * 基準を日付にする（見出しは日付を優先する）。
   *
   * **型は任意だが、実際にはほぼ常にある**（docs/decisions/0004・#19）。日を作る経路は
   * core の newDayDefaults を通り、既定で日付が入る（特売からの1週間献立だけは、選んだ開始日から決める）。
   * 型を必須にしないのは:
   * - v1 から移行した日に日付を捏造しないと決めているため（persistence.ts migrateToV3）
   * - archive は凍結スナップショットなので、日付なしの過去データが残り続けるため
   *
   * したがって「日付なしの日」が残る経路は次の4つだけ。読み手はこれだけ想定すればよい:
   * 1. v1 由来の旧データ（移行時に日付を与えない）
   * 2. ユーザーが日付入力を空にした（setDayDate に空文字）
   * 3. 端末時計が表示・保存の範囲外で、既定日付を決められなかった（newDayDefaults が undefined）
   * 4. 編集中で id も日付も重なっていた日（normalizePlan が2件目以降の日付を外す・#92）
   */
  date?: string;
  entries: Entry[];
}

/** ローカル保存の単位（spec §3）。 */
export interface Plan {
  version: number;
  targetTier: TargetTier;
  days: Day[];
  /**
   * アーカイブ（退避した日）。任意・追加専用（版据え置き）。新しいものが末尾＝表示は新しい順。
   * **端末ローカル専用**（殿判断 2026-07-02）: localStorage には保存するが同期には載せない
   * （push で除外・取り込み時はローカルを保持）。同期の全置換(LWW)で履歴が消えるのを避けるため。
   * 別キーでなく Plan に同居させるのは、days と同一ロードで読め、archiveDay/restoreDay が days と
   * 原子的に（1つの plan 更新で）移動できるため。買い物リスト・過不足には含めない読み取り履歴（#13）。
   */
  archive?: Day[];
}

export interface SvRange {
  min: number;
  max: number;
}

/** 目標SVテーブル（spec §4 / 付録 A-1）。 */
export type TargetTable = Record<TargetTier, Record<Category, SvRange>>;

/**
 * 料理例シードの1件（spec §5 / 付録 A-2）。1件は「ある区分・あるSVに相当する料理名の集合」であって、
 * 料理1品ではない（そのため Dish ではなく CategoryExample。旧名 DishExample は Dish と紛らわしく改名した）。
 */
export interface CategoryExample {
  category: Category;
  sv: number;
  examples: string[];
}

/** 早見表の料理ジャンル。表示・グルーピングはこの順序を正準とする。 */
export const DISH_GENRES = ['washoku', 'yoshoku', 'chuka'] as const;
export type DishGenre = (typeof DISH_GENRES)[number];

/**
 * 公式「つ（SV）早見表」の料理1件。出典・examples.json と統合しない理由は core/dishes.ts の doc が正本。
 * 向きだけ対比しておくと、CategoryExample が「区分 × SV → 料理名」なのに対し、こちらは
 * 「料理名 → 区分ごとの SV」で、複合料理を表せるのはこちら。
 */
export interface Dish {
  name: string;
  genre: DishGenre;
  /**
   * 区分ごとの SV。**0 の区分はキーを持たない**（公式表の空欄に対応。100件ぶんの 0 を並べない）。
   * 果物は全件で不在: 早見表は「料理」の表で、果物はそのまま食べるため料理として載らない。
   */
  sv: Partial<Record<Category, number>>;
}

/** 買い物リストの1項目（同名・同単位で合算済み。フィールド順は Ingredient に揃える）。 */
export interface ShoppingItem {
  name: string;
  amount: number;
  unit: string;
}
