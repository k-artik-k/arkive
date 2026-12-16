import { Component } from 'react';
import OpenBookIllustration from './OpenBookIllustration';
import '../pages/ErrorPage.css';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '', isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    const msg = error?.message || '';
    const isChunkError =
      /dynamically imported module|loading chunk|failed to fetch/i.test(msg);
    return { hasError: true, errorMessage: msg, isChunkError };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-page standalone">
          <div className="error-card">
            <OpenBookIllustration variant="broken" />
            <div className="error-badge">
              {this.state.isChunkError ? 'Update Available' : '500 · Boundary'}
            </div>
            <h1 className="error-title">
              {this.state.isChunkError
                ? 'A newer edition of arKive is ready'
                : 'A page slipped out of place'}
            </h1>
            <p className="error-description">
              {this.state.isChunkError
                ? 'A freshly deployed update changed page assets. Reload to open the latest version.'
                : 'arKive hit an unexpected error while rendering this screen.'}
            </p>
            {this.state.errorMessage && !this.state.isChunkError && (
              <div className="error-technical">{this.state.errorMessage}</div>
            )}
            <div className="error-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: '', isChunkError: false });
                  window.location.assign('/');
                }}
              >
                Reload arKive
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => window.location.reload()}
              >
                Retry this page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
