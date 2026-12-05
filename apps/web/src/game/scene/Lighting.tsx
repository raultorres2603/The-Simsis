export function Lighting() {
  return (
    <>
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#e8f6ff', '#6f8f5c', 0.75]} />
      <directionalLight
        castShadow
        color="#fff2d8"
        intensity={2.15}
        position={[14, 22, 10]}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      >
        <orthographicCamera attach="shadow-camera" args={[-24, 24, 24, -24, 1, 80]} />
      </directionalLight>
      <directionalLight color="#bcdcff" intensity={0.42} position={[-12, 10, -10]} />
    </>
  );
}
