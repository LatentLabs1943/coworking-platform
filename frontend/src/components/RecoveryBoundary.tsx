import { Component } from 'react';
import type { ReactNode } from 'react';

export class RecoveryBoundary extends Component<{ children: ReactNode; calendar?: boolean }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <section className="panel my-5" role="alert"><h2>{this.props.calendar ? 'The calendar could not open.' : 'This page could not open.'}</h2><p className="helper mb-4">Your saved reservations are unchanged. Reload to try again; unsaved entries will be cleared.</p><button className="button button-dark" onClick={() => location.reload()}>Reload page</button></section>;
  }
}
