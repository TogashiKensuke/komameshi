import sampleDayJson from '../data/sample-day.json';
import type { Entry, Meal } from './types';

/** サンプルの1日の料理1件（id は採番が副作用なので持たない。UI が追加時に振る）。食事は必ず決めておく。 */
export type SampleEntry = Pick<Entry, 'category' | 'sv' | 'dishName'> & { meal: Meal };

/**
 * 初回の「サンプルの1日」（#36）。初めて開いた人が入力せずに過不足ゲージと一品提案を見られるようにする。
 *
 * 中身の約束（sample.test.ts が固定する）:
 * - 料理名と SV はすべて料理例（examples.json）に実在する組み合わせ（架空の数値を見せない）
 * - 基本形の目標で**副菜だけが不足**し、他の4区分は適量（不足→一品提案の流れが1画面で見える）
 */
export const SAMPLE_DAY = sampleDayJson as SampleEntry[];
