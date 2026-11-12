import { REVIEW_DAYS, weeklyReview } from '../core';
import type { Plan } from '../core';
import { CATEGORY_LABELS, STATUS_LABELS } from '../lib/labels';
import { readingPageForCategory } from '../lib/reading';
import { CategoryMark } from './CategoryMark';

// 週ごとのふり返り（#38）: 直近7日の区分別の「不足・適量・過剰」の日数と、連続記録。
// 集計は core の weeklyReview が正本。ここは並べるだけ（今日は呼び出し側＝カレンダーが持つ値を受け取る）。
export function WeeklyReview({ plan, today }: { plan: Plan; today: string }) {
  const review = weeklyReview(plan, today);
  if (review.recordedDays === 0) return null;
  const weak = review.mostUnder;
  const weakReading = weak ? readingPageForCategory(weak) : null;

  return (
    <section className="review" aria-label={`直近${REVIEW_DAYS}日のふり返り`}>
      <h3 className="review-heading">
        直近{REVIEW_DAYS}日のふり返り
        <span className="review-meta">
          記録 {review.recordedDays}日
          {review.streak > 1 && <> ／ {review.streak}日連続で記録中</>}
        </span>
      </h3>
      <table className="review-table">
        <thead>
          <tr>
            <th scope="col">区分</th>
            <th scope="col">{STATUS_LABELS.under}</th>
            <th scope="col">{STATUS_LABELS.ok}</th>
            <th scope="col">{STATUS_LABELS.over}</th>
          </tr>
        </thead>
        <tbody>
          {review.byCategory.map(({ category, counts }) => (
            <tr key={category} className={category === weak ? 'is-weak' : undefined}>
              <th scope="row">
                <CategoryMark category={category} className="review-cat" />
              </th>
              <td>{counts.under}日</td>
              <td>{counts.ok}日</td>
              <td>{counts.over}日</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="review-note">
        昨日までの{REVIEW_DAYS}日で、料理を1件でも記録した日を数えます（献立を先に入れておいた日も含みます）。
        記録していない食事の分も「不足」に入ります。
      </p>
      {weak && weakReading && (
        <p className="review-hint">
          この{REVIEW_DAYS}日でいちばん不足しがちなのは<strong>{CATEGORY_LABELS[weak]}</strong>です。{' '}
          <a href={weakReading.href}>{weakReading.title}</a>
        </p>
      )}
    </section>
  );
}
