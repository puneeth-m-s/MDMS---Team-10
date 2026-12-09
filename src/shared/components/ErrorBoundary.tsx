import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled by fallback UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="utility-page" role="alert">
          <section className="utility-card">
            <h1>Something went wrong</h1>
            <p>An unexpected error occurred. Reload the page to continue.</p>
            <button type="button" className="button button-primary" onClick={() => window.location.reload()}>
              Reload page
            </button>
          </section>
        </main>
      )
    }
    return this.props.children
  }
}
