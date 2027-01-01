import * as T from 'three'
import { siteUniforms } from './deckLight.ts'

// The last things done to a picture of the deck: lamps bleed a little, the corners fall away, and the
// colours are pushed towards the comic's, warm in the light and cold in the dark. Three small
// passes at a quarter of the size and one at full size.
const vertex = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }'
const pass = (fragmentShader: string, uniforms: Record<string, T.IUniform>) =>
  new T.ShaderMaterial({ vertexShader: vertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending })
const target = () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })

export class Bloom {
  private a = target()
  private b = target()
  private c = target()
  private d = target()
  private page = new T.Scene()
  private flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private sheet = new T.Mesh<T.PlaneGeometry, T.Material>(new T.PlaneGeometry(2, 2))
  private bright = pass(`uniform sampler2D from; uniform vec2 px; uniform float knee; varying vec2 vUv;
vec3 hot(vec2 o){ vec3 c=min(texture2D(from,vUv+o*px).rgb,vec3(14.)); float l=max(c.r,max(c.g,c.b)); return c*max(0.,l-knee)/max(l,1e-4)/(1.+l*.12); }
void main(){ gl_FragColor=vec4((hot(vec2(-1.,-1.))+hot(vec2(1.,-1.))+hot(vec2(-1.,1.))+hot(vec2(1.,1.)))*.25,1.); }`, { from: { value: null }, px: { value: new T.Vector2() }, knee: { value: 1 } })
  private blur = pass(`uniform sampler2D from; uniform vec2 px; varying vec2 vUv;
void main(){ vec3 c=texture2D(from,vUv).rgb*.227;
c+=(texture2D(from,vUv+px*1.385).rgb+texture2D(from,vUv-px*1.385).rgb)*.316;
c+=(texture2D(from,vUv+px*3.231).rgb+texture2D(from,vUv-px*3.231).rgb)*.0703;
gl_FragColor=vec4(c,1.); }`, { from: { value: null }, px: { value: new T.Vector2() } })
  readonly near = { value: this.b.texture }
  readonly far = { value: this.d.texture }
  constructor(private renderer: T.WebGLRenderer) {
    this.sheet.frustumCulled = false
    this.page.add(this.sheet)
  }
  private run(mat: T.ShaderMaterial, from: T.Texture, to: T.WebGLRenderTarget | null, x: number, y: number) {
    mat.uniforms.from.value = from
    mat.uniforms.px.value.set(x, y)
    this.show(mat, to)
  }
  show(mat: T.Material, to: T.WebGLRenderTarget | null) {
    this.sheet.material = mat
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.page, this.flat)
  }
  make(from: T.Texture, width: number, height: number, knee: number) {
    const w = Math.max(1, width >> 2), h = Math.max(1, height >> 2)
    if (this.a.width !== w || this.a.height !== h) {
      for (const t of [this.a, this.b]) t.setSize(w, h)
      for (const t of [this.c, this.d]) t.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2))
    }
    this.bright.uniforms.knee.value = knee
    this.run(this.bright, from, this.a, 1 / width, 1 / height)
    this.run(this.blur, this.a.texture, this.c, 1 / w, 0)
    this.run(this.blur, this.c.texture, this.d, 0, 4 / h)
    this.run(this.blur, this.d.texture, this.c, 4 / w, 0)
    this.run(this.blur, this.c.texture, this.d, 0, 4 / h)
    // The tight one last, so it can borrow the same sheet.
    this.run(this.blur, this.a.texture, this.b, 1 / w, 0)
    this.run(this.blur, this.b.texture, this.a, 0, 1 / h)
    this.near.value = this.a.texture
  }
}

// The air between the camera and the floor, at half the size. The dust in it is lit by the same picture of the lamps that
// lights the floor, so a doorway throws a shaft, and by whatever's just gone off. In the alpha: how much light corners lose.
const airUniforms = () => ({
  depth: { value: null as T.Texture | null }, px: { value: new T.Vector2() }, back: { value: new T.Matrix4() }, eye: { value: new T.Vector3() }, look: { value: new T.Vector3() }, lens: { value: new T.Vector2() },
  siteGlow: siteUniforms.siteGlow, siteSight: siteUniforms.siteSight, deckSize: siteUniforms.deckSize, flashAt: { value: new T.Vector3() }, flashColor: { value: new T.Color(0) }, haze: { value: 1 },
})
const air = `uniform sampler2D depth, siteGlow, siteSight; uniform vec2 px, deckSize, lens; uniform mat4 back; uniform vec3 eye, look, flashAt, flashColor; uniform float haze; varying vec2 vUv;
vec3 spot(vec2 uv){ vec4 p=back*vec4(vec3(uv,texture2D(depth,uv).r)*2.-1.,1.); return p.xyz/p.w; }
void main(){
  vec3 here=spot(vUv);
  // Which way it's facing, from whichever neighbour's on the same surface.
  vec3 r=spot(vUv+vec2(px.x,0.))-here, l=here-spot(vUv-vec2(px.x,0.)), u=spot(vUv+vec2(0.,px.y))-here, d=here-spot(vUv-vec2(0.,px.y));
  vec3 n=normalize(cross(dot(r,r)<dot(l,l)?r:l,dot(u,u)<dot(d,d)?u:d));
  vec3 to=here-eye; float far=dot(to,look), noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float reach=.5, shut=0.;
  for(int i=0;i<9;i++){
    float a=(float(i)+noise)*2.39996, k=(float(i)+.5)/9.;
    vec2 uv=vUv+vec2(cos(a),sin(a))*k*reach*lens/far;
    vec3 v=spot(uv)-here; float dd=dot(v,v);
    shut+=max(0.,dot(v,n)-.02-.004*far*.1)/(dd+.02)*max(0.,1.-dd/(reach*reach));
  }
  float open=clamp(1.-shut*.052*2.2,0.,1.);
  vec3 lit=vec3(0.), ray=normalize(to);
  float end=length(to), top=1.7, start=ray.y<-.01?max(0.,(top-eye.y)/ray.y):end;
  float span=max(0.,min(end,start+9.)-start);
  if(span>0.) for(int i=0;i<6;i++){
    vec3 p=eye+ray*(start+span*(float(i)+noise)/6.);
    vec3 g=texture2D(siteGlow,(p.xz+deckSize*.5+4.)/(deckSize+8.)).rgb;
    float seen=texture2D(siteSight,(p.xz+deckSize*.5+1.)/(deckSize+2.)).r;
    vec3 off=p-flashAt;
    lit+=(g*g*3.*seen+vec3(.012,.016,.022))*smoothstep(top,.2,p.y)+flashColor/(.35+dot(off,off)*1.6);
  }
  gl_FragColor=vec4(lit*span/6.*.036*haze,open);
}`

export class Finish {
  private view: T.WebGLRenderTarget
  private print: T.ShaderMaterial
  private thin = target()
  private air = pass(air, airUniforms())
  private clear = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  // Whether the air's drawn at all, and whatever's burning in it.
  airy = true
  readonly flash = { at: this.air.uniforms.flashAt.value as T.Vector3, color: this.air.uniforms.flashColor.value as T.Color }
  constructor(private renderer: T.WebGLRenderer, private bloom: Bloom, samples: number) {
    this.clear.needsUpdate = true
    this.view = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples, depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType) })
    this.print = pass(`uniform sampler2D view, near, far, thin; uniform vec2 px, dot1; uniform float exposure, soften; varying vec2 vUv;
float luma(vec2 o){ float l=dot(texture2D(view,vUv+o*dot1).rgb,vec3(.3,.59,.11)); return l/(1.+l); }
vec3 developed(vec3 c){
  const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777);
  const mat3 B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  c=A*(c*exposure/.6);
  return clamp(B*((c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081)),0.,1.);
}
void main(){
  vec4 c=texture2D(view,vUv);
  // With no multisampling, run along each edge and blur it that way. Costs a slow machine far less.
  if(soften>0.){
    float nw=luma(vec2(-1.,1.)), ne=luma(vec2(1.,1.)), sw=luma(vec2(-1.,-1.)), se=luma(vec2(1.,-1.)), m=luma(vec2(0.));
    float least=min(m,min(min(nw,ne),min(sw,se))), most=max(m,max(max(nw,ne),max(sw,se)));
    if(most-least>max(.02,most*.11)){
      vec2 way=vec2((sw+se)-(nw+ne),(ne+se)-(nw+sw))*vec2(1.,-1.);
      way=clamp(way/(min(abs(way.x),abs(way.y))+max((nw+ne+sw+se)*.03,.008)),-6.,6.)*dot1;
      c=.5*(texture2D(view,vUv+way*(-1./6.))+texture2D(view,vUv+way/6.));
    }
  }
  // Four soft looks at the half-size picture take the speckle out of it.
  vec4 a0=texture2D(thin,vUv+px*vec2(-1.5,-.5)), a1=texture2D(thin,vUv+px*vec2(.5,-1.5)), a2=texture2D(thin,vUv+px*vec2(1.5,.5)), a3=texture2D(thin,vUv+px*vec2(-.5,1.5));
  vec4 veil=(a0+a1+a2+a3)*.25;
  // What shines isn't darkened by the corner it's in.
  c.rgb*=mix(veil.a,1.,smoothstep(.7,1.6,max(c.r,max(c.g,c.b))));
  c.rgb+=veil.rgb;
  vec3 bleed=texture2D(near,vUv).rgb*.34+texture2D(far,vUv).rgb*.5;
  vec2 q=vUv-.5;
  float edge=1.-dot(q,q)*.62;
  vec3 k=developed((c.rgb+bleed)*edge);
  float grey=dot(k,vec3(.299,.587,.114));
  // Ink in the shadows, cream in the lights.
  k=mix(k,k*k*(3.-2.*k),.34);
  k*=mix(vec3(.9,.98,1.1),vec3(1.05,1.,.93),smoothstep(.04,.62,grey));
  k=mix(vec3(grey),k,1.1);
  k=clamp(k,0.,1.);
  k=mix(k*12.92,1.055*pow(max(k,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,k));
  // A little grain, or the dark comes out in stripes.
  k+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/160.;
  float solid=max(c.a,min(1.,max(bleed.r,max(bleed.g,bleed.b))));
  gl_FragColor=vec4(k*solid,solid);
}`, { view: { value: this.view.texture }, thin: { value: null }, px: { value: new T.Vector2() }, near: bloom.near, far: bloom.far, exposure: { value: 1 }, soften: { value: 0 }, dot1: { value: new T.Vector2() } })
  }
  edges(samples: number) {
    if (this.view.samples === samples) return
    this.view.dispose()
    this.view.samples = samples
  }
  dispose() {
    for (const t of [this.view, this.thin]) t.dispose()
  }
  render(scene: T.Scene, lens: T.PerspectiveCamera) {
    const { renderer: r, view } = this, { width, height } = r.domElement
    if (view.width !== width || view.height !== height) view.setSize(width, height)
    const tone = r.toneMapping
    r.toneMapping = T.NoToneMapping
    r.setRenderTarget(view)
    r.render(scene, lens)
    this.bloom.make(view.texture, width, height, 0.95)
    if (this.airy) {
      const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1), a = this.air.uniforms, p = lens.projectionMatrix.elements
      if (this.thin.width !== w || this.thin.height !== h) this.thin.setSize(w, h)
      a.depth.value = view.depthTexture
      a.px.value.set(1 / width, 1 / height)
      a.back.value.multiplyMatrices(lens.matrixWorld, lens.projectionMatrixInverse)
      a.eye.value.setFromMatrixPosition(lens.matrixWorld)
      lens.getWorldDirection(a.look.value)
      a.lens.value.set(p[0] / 2, p[5] / 2)
      this.bloom.show(this.air, this.thin)
      this.print.uniforms.px.value.set(1 / w, 1 / h)
    }
    this.print.uniforms.thin.value = this.airy ? this.thin.texture : this.clear
    this.print.uniforms.soften.value = view.samples ? 0 : 1
    this.print.uniforms.dot1.value.set(1 / width, 1 / height)
    this.print.uniforms.exposure.value = r.toneMappingExposure
    this.bloom.show(this.print, null)
    r.toneMapping = tone
  }
}
