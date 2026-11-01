import { Component, type ErrorInfo, type ReactNode } from "react";

/** Keeps one bad payload from blanking the whole console. Reset by changing `resetKey`. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[kavach] render error", error, info.componentStack);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card card-pad mx-auto mt-10 max-w-xl text-center">
        <div className="text-lg font-semibold">This view hit an unexpected response</div>
        <p className="mt-1 text-sm text-muted">{this.state.error.message}</p>
        <button className="btn-outline mt-4" onClick={() => this.setState({ error: null })}>
          Try again
        </button>
      </div>
    );
  }
}
