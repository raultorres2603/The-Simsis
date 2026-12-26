/**
 * Contact shadows: the soft dark where things touch or nearly do (TASK-083).
 *
 * It takes the place of the `SSAOEffect` of the composer, which needed the whole scene drawn again
 * to know which way every surface faces and showed grain as soon as it was strong enough to be
 * seen. This one works out the surface from the depth that is already there, in one small pass:
 *
 * 1. For each pixel of a half-size target, a few reads of the depth around it say how much of the
 *    sky the neighbours hide. Every pixel of a 4 x 4 block looks in its own directions.
 * 2. When the picture is put together, each pixel takes the mean of its 4 x 4 block, so it has
 *    sixteen times the reads and no grain. Parts at another depth count less.
 */
import { BlendFunction, Effect, EffectAttribute, ShaderPass } from 'postprocessing';
import {
  HalfFloatType,
  NoBlending,
  RGFormat,
  ShaderMaterial,
  Uniform,
  WebGLRenderTarget,
  type Camera,
  type DepthPackingStrategies,
  type Texture,
  type WebGLRenderer,
} from 'three';

/** Metres around a point in which something can shade it. */
export const OCCLUSION_REACH = 1;
/** Metres over a surface before something counts, against stripes on flat ground. */
const SURFACE_BIAS = 0.012;
/** Metres in depth at which a neighbour counts half as much in the mean. */
const DEPTH_TOLERANCE = 0.12;

const OCCLUSION_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4( position.xy, 1.0, 1.0 );
}
`;

const OCCLUSION_FRAGMENT = /* glsl */ `
uniform highp sampler2D depthBuffer;
uniform mat4 projection;
uniform mat4 projectionInverse;
varying vec2 vUv;

/** Ordered pattern: neighbouring pixels look in directions as different as possible. */
const int ORDER[ 16 ] = int[ 16 ]( 0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5 );
/** Turn between two reads that never lines up with an earlier one. */
const float GOLDEN_ANGLE = 2.3999632;

/** The position is that of the texel which is read, not of the point asked for, or flat ground gets stripes. */
vec3 viewPosition( const in ivec2 texel ) {
  ivec2 size = textureSize( depthBuffer, 0 );
  ivec2 inside = clamp( texel, ivec2( 0 ), size - 1 );
  float depth = texelFetch( depthBuffer, inside, 0 ).r;
  vec3 p = vec3( ( vec2( inside ) + 0.5 ) / vec2( size ), depth ) * 2.0 - 1.0;
  // The product with the matrix, without the twelve terms that are zero in every projection.
  mat4 m = projectionInverse;
  vec3 view = vec3( m[ 0 ][ 0 ] * p.x, m[ 1 ][ 1 ] * p.y, m[ 2 ][ 2 ] * p.z ) + m[ 3 ].xyz;
  return view / ( m[ 2 ][ 3 ] * p.z + m[ 3 ][ 3 ] );
}

/** The slope towards the neighbour on the same surface: the one with the smaller step in depth. */
vec3 slope( const in vec3 here, const in ivec2 texel, const in ivec2 along ) {
  vec3 back = here - viewPosition( texel - along );
  vec3 ahead = viewPosition( texel + along ) - here;
  return abs( back.z ) < abs( ahead.z ) ? back : ahead;
}

void main() {
  vec2 size = vec2( textureSize( depthBuffer, 0 ) );
  ivec2 texel = ivec2( vUv * size );
  vec3 here = viewPosition( texel );
  vec3 normal = normalize(
    cross( slope( here, texel, ivec2( 1, 0 ) ), slope( here, texel, ivec2( 0, 1 ) ) ) );

  float w = projection[ 2 ][ 3 ] * here.z + projection[ 3 ][ 3 ];
  vec2 reach = 0.5 * REACH * size * vec2( projection[ 0 ][ 0 ], projection[ 1 ][ 1 ] ) / w;
  ivec2 cell = ivec2( gl_FragCoord.xy ) & 3;
  float turn = float( ORDER[ cell.y * 4 + cell.x ] ) / 16.0;

  float hidden = 0.0;
  for ( int i = 0; i < SAMPLES; i ++ ) {
    float share = ( float( i ) + fract( turn * 5.0 + 0.5 ) ) / float( SAMPLES );
    float angle = float( i ) * GOLDEN_ANGLE + turn * 6.2831853;
    vec2 offset = reach * share * vec2( cos( angle ), sin( angle ) );
    vec3 there = viewPosition( texel + ivec2( round( offset ) ) ) - here;
    float squared = dot( there, there );
    float near = max( 0.0, 1.0 - squared / ( REACH * REACH ) );
    hidden += near * max( 0.0, dot( there, normal ) - BIAS ) / ( squared + 0.01 );
  }
  gl_FragColor = vec4( hidden * REACH / float( SAMPLES ), - here.z, 0.0, 1.0 );
}
`;

/** Each read sits between four texels, where the filter of the texture returns their mean. */
const APPLY_FRAGMENT = /* glsl */ `
uniform highp sampler2D occlusion;
uniform float strength;

void mainImage( const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor ) {
  vec2 size = vec2( textureSize( occlusion, 0 ) );
  vec2 corner = floor( uv * size + 0.5 );
  float distance = - getViewZ( depth );
  float hidden = 0.0;
  float total = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    vec2 block = texture2D( occlusion, ( corner + vec2( i & 1, i >> 1 ) * 2.0 - 1.0 ) / size ).rg;
    float away = ( block.g - distance ) / TOLERANCE;
    float weight = 1.0 / ( 1.0 + away * away );
    hidden += block.r * weight;
    total += weight;
  }
  outputColor = vec4( vec3( exp( - strength * hidden / total ) ), inputColor.a );
}
`;

function glFloat(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : String(value);
}

export interface ContactOcclusionOptions {
  /** Reads of the depth for each pixel of the small target. */
  readonly samples: number;
  /** Side of that target, as a share of the picture. */
  readonly resolutionScale: number;
  readonly strength: number;
}

export class ContactOcclusionEffect extends Effect {
  private readonly target: WebGLRenderTarget;
  private readonly occlusionMaterial: ShaderMaterial;
  private readonly occlusionPass: ShaderPass;

  constructor(
    camera: Camera,
    private readonly options: ContactOcclusionOptions,
  ) {
    const target = new WebGLRenderTarget(1, 1, {
      depthBuffer: false,
      format: RGFormat,
      type: HalfFloatType,
    });
    super('ContactOcclusionEffect', APPLY_FRAGMENT, {
      blendFunction: BlendFunction.MULTIPLY,
      attributes: EffectAttribute.DEPTH,
      defines: new Map([['TOLERANCE', glFloat(DEPTH_TOLERANCE)]]),
      uniforms: new Map<string, Uniform>([
        ['occlusion', new Uniform(target.texture)],
        ['strength', new Uniform(options.strength)],
      ]),
    });
    this.target = target;
    this.occlusionMaterial = new ShaderMaterial({
      name: 'ContactOcclusion',
      defines: {
        SAMPLES: options.samples,
        REACH: glFloat(OCCLUSION_REACH),
        BIAS: glFloat(SURFACE_BIAS),
      },
      uniforms: {
        depthBuffer: new Uniform(null),
        // The camera writes into these two matrices, so a zoom needs nothing here.
        projection: new Uniform(camera.projectionMatrix),
        projectionInverse: new Uniform(camera.projectionMatrixInverse),
      },
      vertexShader: OCCLUSION_VERTEX,
      fragmentShader: OCCLUSION_FRAGMENT,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.occlusionPass = new ShaderPass(this.occlusionMaterial);
  }

  override setDepthTexture(texture: Texture, _packing?: DepthPackingStrategies): void {
    this.occlusionMaterial.uniforms.depthBuffer!.value = texture;
  }

  override setSize(width: number, height: number): void {
    const { resolutionScale } = this.options;
    this.target.setSize(
      Math.max(1, Math.round(width * resolutionScale)),
      Math.max(1, Math.round(height * resolutionScale)),
    );
  }

  override update(renderer: WebGLRenderer): void {
    this.occlusionPass.render(renderer, null, this.target);
  }
}
