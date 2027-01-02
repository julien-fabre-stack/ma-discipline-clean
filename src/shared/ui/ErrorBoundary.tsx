import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * Dernier filet : sans lui, une erreur d'affichage vide tout l'écran. Styles en
 * dur, car le thème peut lui-même être en cause.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Erreur d'affichage :", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center px-8 text-center"
        style={{ background: '#15121C', color: '#F3EDE7' }}
      >
        <div className="text-lg font-bold mb-2">Un problème est survenu</div>
        <div className="text-sm mb-5" style={{ color: '#9C90A8' }}>
          Tes données sont conservées. Recharge l'app pour continuer.
        </div>
        <button
          onClick={() => window.location.reload()}
          className="px-6 py-3 rounded-2xl font-bold"
          style={{ background: '#FF7A45', color: '#1A1206' }}
        >
          Recharger
        </button>
        <div className="text-xs mt-5" style={{ color: '#9C90A8' }}>{this.state.error.message}</div>
      </div>
    );
  }
}
