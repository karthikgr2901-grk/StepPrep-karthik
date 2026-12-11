import { Component } from 'react';
import { Button } from './Button';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container" style={{ paddingTop: '48px', paddingBottom: '48px' }}>
          <div className="surface-panel stack-4">
            <h1>Something went wrong</h1>
            <p className="text-sm text-muted">
              {this.state.message}
            </p>
            <div>
              <Button
                variant="primary"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  window.location.href = '/';
                }}
              >
                Return to home
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
