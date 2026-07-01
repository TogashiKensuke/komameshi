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
          <h1>ツールを表示できませんでした</h1>
          <p>
            お使いの環境でエラーが発生しました。ページを再読み込みしても直らない場合は、
            保存データを消して開き直すか、別のブラウザ／https でのアクセスをお試しください。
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
