import { Component } from "react";

// Catches a page that could not be downloaded or crashed while drawing, so the menu stays usable and the admin sees
// what happened. Give it a `key` that changes with the address: moving to another page then starts clean.
export default class PageBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="banner banner--error" role="alert">
        <span>This page could not be shown. Check your connection, then reload.</span>
        <button type="button" className="secondary-button admin-button admin-button--sm" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
