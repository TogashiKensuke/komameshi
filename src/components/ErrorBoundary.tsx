import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

// 島の描画/初期化が throw したとき、fallback スロットの「読み込み中…」が固着するのを防ぐ。
// 原因（例: 非対応環境）をユーザーに見せ、リロード導線を出す。
// onReset が渡されたら「保存データを消して開き直す」導線も出す（壊れた保存データで
// 再読込しても同じ throw を繰り返す復帰不能ループからの脱出用）。
interface Props {
  children: ReactNode;
  onReset?: () => void;
}
interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('komameshi tool crashed:', error, info);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="container app-error" role="alert">
          {/* h2: ページの h1 は app.astro の静的 .app-intro が持つため、エラー UI では h2 にして二重 h1 を避ける。 */}
          <h2>ツールを表示できませんでした</h2>
          <p>
            エラーが発生しました。まず「再読み込み」をお試しください（多くの場合これで直ります）。
            それでも直らないときの最終手段として、保存データを消して開き直せます。
          </p>
          <button type="button" className="btn-add" onClick={() => location.reload()}>
            再読み込み
          </button>
          {this.props.onReset && (
            <button type="button" className="btn-quiet" onClick={this.props.onReset}>
              保存データを消して開き直す
            </button>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}
