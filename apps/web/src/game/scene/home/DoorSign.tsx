import { useEffect, useMemo } from 'react';
import { createSignTexture } from '../world/SignTexture';

/** A small plate beside or over a door, and the lit mat that shows where to stand. */
export function DoorSign({
  text,
  sign,
  mat,
  width = 0.9,
  highlighted = true,
}: {
  text: string;
  /** Centre of the plate. */
  sign: readonly [number, number, number];
  /** Centre of the mat on the floor. */
  mat: readonly [number, number];
  width?: number;
  highlighted?: boolean;
}) {
  const texture = useMemo(
    () =>
      createSignTexture(
        text,
        {
          background: '#23303f',
          foreground: '#ffffff',
          accent: highlighted ? '#ffb347' : '#8b97a6',
        },
        { width: 512, height: Math.round(512 * (0.36 / width)) },
      ),
    [text, width, highlighted],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <>
      <mesh position={[sign[0], sign[1], sign[2]]}>
        <planeGeometry args={[width, 0.36]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {highlighted ? (
        <mesh position={[mat[0], 0.024, mat[1]]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.1, 0.7]} />
          <meshBasicMaterial color="#ffb347" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      ) : null}
    </>
  );
}
