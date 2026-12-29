import { Component, type ReactNode } from "react";
import { i18n } from "../i18n";

/** Without this, React removes the whole interface after a render error and leaves an empty window. */
export class ErrorBoundary extends Component<{ children: ReactNode; onReload(): void }, { error?: unknown }> {
  state: { error?: unknown } = {};

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error("unknown") };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <main className="crash" role="alert">
      <h1>{i18n.t("crash.title")}</h1>
      <p>{i18n.t("crash.help")}</p>
      <code>{error instanceof Error ? error.message : String(error)}</code>
      <button type="button" className="button" onClick={this.props.onReload}>{i18n.t("crash.reload")}</button>
    </main>;
  }
}
