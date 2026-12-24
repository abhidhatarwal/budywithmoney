import { Component, type ErrorInfo, type ReactNode } from 'react';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui/button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Ledgrly runtime error:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-background flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-3xl bg-card border border-border/60 shadow-xl p-6 text-center space-y-4">
          <BrandLogo className="w-14 h-14 rounded-2xl mx-auto shadow-md" />
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-foreground">Something went wrong</h1>
            <p className="text-xs text-muted-foreground break-words">{this.state.message}</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1 rounded-2xl"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.assign('/');
              }}
            >
              Dashboard
            </Button>
            <Button
              className="flex-1 rounded-2xl bg-gradient-to-r from-[#065F46] to-[#10B981] text-white"
              onClick={() => window.location.reload()}
            >
              Reload
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
