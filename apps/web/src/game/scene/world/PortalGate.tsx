import { translate, type WorldPortal } from '@the-simsis/game-config';
import { useEffect, useMemo } from 'react';
import { useGameStore } from '../../../state/useGameStore';
import { createSignTexture } from './SignTexture';

const POST_HEIGHT = 3.2;
const GATE_HALF_WIDTH = 1.5;

/**
 * Walk-in door to another map: two posts, a lintel with a text sign, and a
 * floor mat at the approach point. Procedural and tiny, so it is the same on
 * every graphics tier.
 */
export function PortalGate({
  portal,
  compact = false,
}: {
  portal: WorldPortal;
  compact?: boolean;
}) {
  const locale = useGameStore((state) => state.locale);
  const label = translate(locale, portal.labelKey);
  const texture = useMemo(
    () =>
      createSignTexture(label, { background: '#23303f', foreground: '#ffffff', accent: '#ffb347' }),
    [label],
  );
  useEffect(() => () => texture.dispose(), [texture]);

  const { x, z } = portal.position;
  if (compact) {
    // Stairs and escalators are drawn by the scene; the portal only adds a floor mat and a label.
    return (
      <group position={[x, 0, z]}>
        <mesh position={[0, 2.6, portal.approach.z - z]}>
          <planeGeometry args={[GATE_HALF_WIDTH * 2 + 0.3, 0.8]} />
          <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.03, portal.approach.z - z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[GATE_HALF_WIDTH * 2, 1.2]} />
          <meshBasicMaterial color="#ffb347" transparent opacity={0.35} />
        </mesh>
      </group>
    );
  }
  return (
    <group position={[x, 0, z]}>
      <mesh position={[-GATE_HALF_WIDTH, POST_HEIGHT / 2, 0]} castShadow>
        <boxGeometry args={[0.3, POST_HEIGHT, 0.3]} />
        <meshStandardMaterial color="#3a4a5e" roughness={0.7} />
      </mesh>
      <mesh position={[GATE_HALF_WIDTH, POST_HEIGHT / 2, 0]} castShadow>
        <boxGeometry args={[0.3, POST_HEIGHT, 0.3]} />
        <meshStandardMaterial color="#3a4a5e" roughness={0.7} />
      </mesh>
      <mesh position={[0, POST_HEIGHT + 0.4, 0]}>
        <planeGeometry args={[GATE_HALF_WIDTH * 2 + 0.3, 0.8]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.02, portal.approach.z - z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[GATE_HALF_WIDTH * 2, 1.2]} />
        <meshBasicMaterial color="#ffb347" transparent opacity={0.35} />
      </mesh>
    </group>
  );
}
