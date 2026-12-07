import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';

interface AssetErrorBoundaryProps {
  children: ReactNode;
  fallback: ReactNode;
  resetKey?: string;
  onError?: (error: Error) => void;
}

interface AssetErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches errors thrown by an asset loader after Suspense resolves or rejects.
 * Changing `resetKey` clears a previous failure, so changing an asset path does
 * not permanently pin the boundary to an error fallback.
 */
export class AssetErrorBoundary extends Component<
  AssetErrorBoundaryProps,
  AssetErrorBoundaryState
> {
  override state: AssetErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): AssetErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: unknown, _info: ErrorInfo): void {
    const normalized = error instanceof Error ? error : new Error(String(error));
    this.props.onError?.(normalized);
    if (import.meta.env.DEV) {
      console.error('[asset] failed to load', normalized);
    }
  }

  override componentDidUpdate(previous: AssetErrorBoundaryProps): void {
    if (previous.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  override render(): ReactNode {
    if (this.state.error) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export interface AssetBoundaryProps {
  children: ReactNode;
  errorFallback: ReactNode;
  loadingFallback?: ReactNode;
  resetKey?: string;
  onError?: (error: Error) => void;
}

/**
 * Suspense + error handling for one asset subtree. The error fallback renders
 * in place of the asset, so callers can show a procedural substitute or a
 * visible diagnostic marker instead of leaving an empty spot.
 */
export function AssetBoundary({
  children,
  errorFallback,
  loadingFallback = null,
  resetKey,
  onError,
}: AssetBoundaryProps) {
  return (
    <AssetErrorBoundary fallback={errorFallback} resetKey={resetKey} onError={onError}>
      <Suspense fallback={loadingFallback}>{children}</Suspense>
    </AssetErrorBoundary>
  );
}

/** High-contrast placeholder used when a model cannot be loaded. */
export function AssetErrorPlaceholder({ height = 1 }: { height?: number }) {
  return (
    <group>
      <mesh castShadow position={[0, height / 2, 0]}>
        <boxGeometry args={[height, height, height]} />
        <meshBasicMaterial color="#ff2d95" wireframe />
      </mesh>
    </group>
  );
}
