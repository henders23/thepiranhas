// Draws the planet. There's no mesh: every pixel works out for itself where it lands on the ball, so the edge is
// always a true circle and it's one draw call however far in you go.
import type { Camera } from './camera.ts'

export const lands = 18
const vertex = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`
const fragment = `#version 300 es
precision highp float;precision highp int;
uniform sampler2D ground,chart;
uniform vec2 mid,look,frame;
uniform float lens,far,scale;
uniform vec3 tint[${lands}];
uniform vec4 state[${lands}]; // hover, chosen, neighbour, ready
out vec4 color;
const float PI=3.14159265,reach=4.*PI/180.;

float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float grain(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 toWorld(vec3 v){float cl=cos(look.x),sl=sin(look.x),cp=cos(look.y),sp=sin(look.y);
  float deep=v.z*cp-v.y*sp;return vec3(v.x*cl+deep*sl,v.y*cp+v.z*sp,deep*cl-v.x*sl);}

// Which region this is, how far to its border, and how far inland (negative at sea), both in radians.
// Each of the four nearest samples votes with its own distance, so borders stay smooth however far in you go.
void read(vec2 uv,out int land,out float border,out float inland){
  ivec2 size=textureSize(chart,0);vec2 at=uv*vec2(size)-.5,f=fract(at);ivec2 c=ivec2(floor(at));
  int id[4];float vote[4];inland=0.;
  for(int k=0;k<4;k++){ivec2 o=ivec2(k&1,k>>1),q=c+o;q.x=(q.x+size.x)%size.x;q.y=clamp(q.y,0,size.y-1);
    vec3 t=texelFetch(chart,q,0).rgb*255.;float w=(o.x==1?f.x:1.-f.x)*(o.y==1?f.y:1.-f.y);
    id[k]=int(t.r)/12;vote[k]=w*(t.g+.5)/255.;inland+=w*(t.b/255.-.5);}
  float best=-1.,all=0.;land=0;
  for(int k=0;k<4;k++){float s=0.;for(int j=0;j<4;j++)if(id[j]==id[k])s+=vote[j];if(s>best){best=s;land=id[k];}all+=vote[k];}
  border=(2.*best-all)*reach;inland*=2.*reach;
}

void main(){
  vec2 px=vec2(gl_FragCoord.x,frame.y-gl_FragCoord.y);
  vec2 q=vec2(px.x-mid.x,mid.y-px.y)/lens;
  float a=dot(q,q)+1.,root=far*far-a*(far*far-1.);
  // How close this line of sight passes to the middle of the planet.
  float pass=far*sqrt(1.-1./a),edge=(pass-1.)*lens/sqrt(far*far-1.);
  float t=(far-sqrt(max(root,0.)))/a;
  vec3 v=normalize(vec3(q*t,far-t)),p=toWorld(v);
  vec2 uv=vec2(atan(p.x,p.z)/(2.*PI)+.5,.5-asin(clamp(p.y,-1.,1.))/PI);
  vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x-=round(dx.x);dy.x-=round(dy.x);

  // Space: a few stars, and light caught in the air around the edge.
  vec3 lamp=normalize(vec3(-.55,.62,.56));
  float lit=smoothstep(-.75,.9,dot(normalize(vec3(q,.0001)),normalize(lamp.xy).xyx*vec3(1,1,0)));
  vec3 sky=vec3(.031,.039,.05);
  vec2 cell=floor(px/9.),in9=px-cell*9.-4.5;float star=hash(vec3(cell,7.));
  sky+=step(.988,star)*vec3(.6,.66,.72)*fract(star*7919.)*smoothstep(1.5,.3,length(in9-3.*vec2(fract(star*313.)-.5,fract(star*977.)-.5)));
  float air=max(pass-1.,0.);
  sky+=vec3(.27,.55,.62)*(exp(-air*26.)*.62+exp(-air*7.)*.16)*(.12+.88*lit);
  vec3 col=sky;

  if(edge<1.){
    vec3 base=textureGrad(ground,uv,dx,dy).rgb;
    int land;float border,inland;read(uv,land,border,inland);
    float one=(far-v.z)/lens;                                   // a pixel, in radians
    float close=smoothstep(900.,2000.,scale);
    if(close>0.)base*=1.+close*(grain(p*420.)*.6+grain(p*930.)*.4-.5)*(inland>0.?.22:.06);
    float ashore=smoothstep(-.6*one,.6*one,inland);
    // Whose it is, as a wash that deepens towards the border so the ground still shows.
    vec3 whose=tint[land];vec4 s=state[land];
    float light=dot(base,vec3(.3,.55,.15)),rim=min(border,inland);
    vec3 wash=whose*(.22+light*1.25);
    float deep=.4+.34*exp(-max(rim,0.)/.018)+.12*s.x+.1*s.y;
    vec3 over=mix(base,wash,min(deep,.86))*(1.+.12*s.x+.03*s.y);
    base=mix(base,over,ashore);
    // Coast, then borders, then the ring round the one you've picked.
    base=mix(base,vec3(.03,.06,.075),.55*smoothstep(1.4*one,.2*one,abs(inland)));
    float inside=ashore*smoothstep(1.7*one,.7*one,border);
    base=mix(base,vec3(.035,.04,.045),.85*inside);
    float line=ashore*smoothstep(3.4*one,2.2*one,rim);
    base=mix(base,vec3(.97,.93,.85),line*s.y);
    base=mix(base,vec3(.97,.93,.85),line*(1.-s.y)*(.5*s.x+.3*s.z));
    base+=vec3(.31,.84,.76)*ashore*s.w*.5*exp(-max(rim,0.)/.012);
    // Round it off: a soft light from the upper left, a glint on the water, haze towards the edge.
    float day=smoothstep(-.45,.95,dot(v,lamp));
    base*=.34+.86*day;
    vec3 eye=normalize(vec3(-q,1.));float glint=pow(max(dot(reflect(-lamp,v),eye),0.),26.);
    base+=vec3(.5,.62,.62)*glint*.22*(1.-ashore);
    float haze=pow(1.-clamp(dot(v,normalize(vec3(-v.xy,far-v.z))),0.,1.),3.2);
    base=mix(base,vec3(.36,.62,.68)*(.2+.9*day),haze*.8);
    col=mix(base,sky,smoothstep(-.7,.7,edge));
  }
  color=vec4(col+(hash(vec3(px,3.))-.5)/255.,1.);
}`

export class Painter {
  private gl: WebGL2RenderingContext
  private at: Record<string, WebGLUniformLocation | null> = {}
  private art?: [ImageBitmap, ImageBitmap]
  readonly tint = new Float32Array(lands * 3)
  readonly state = new Float32Array(lands * 4)
  ready = false
  constructor(private canvas: HTMLCanvasElement, private onBack: () => void) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' })
    if (!gl) throw new Error('The planet needs WebGL 2')
    this.gl = gl
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ready = false })
    canvas.addEventListener('webglcontextrestored', () => { if (this.art) this.load(...this.art); this.onBack() })
  }
  load(ground: ImageBitmap, chart: ImageBitmap) {
    this.art = [ground, chart]
    const { gl } = this, program = gl.createProgram()!
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(kind)!
      gl.shaderSource(s, text)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
      gl.attachShader(program, s)
    }
    gl.linkProgram(program)
    gl.useProgram(program)
    gl.bindVertexArray(gl.createVertexArray())
    for (const name of ['ground', 'chart', 'mid', 'look', 'frame', 'lens', 'far', 'scale', 'tint', 'state']) this.at[name] = gl.getUniformLocation(program, name)
    const keep = (unit: number, image: ImageBitmap, smooth: boolean) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST)
      if (!smooth) return
      gl.generateMipmap(gl.TEXTURE_2D)
      const wide = gl.getExtension('EXT_texture_filter_anisotropic')
      if (wide) gl.texParameteri(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    }
    keep(0, ground, true)
    keep(1, chart, false)
    gl.uniform1i(this.at.ground, 0)
    gl.uniform1i(this.at.chart, 1)
    this.ready = true
  }
  draw(cam: Camera, sharp: number) {
    if (!this.ready) return
    const { gl, canvas, at } = this, w = Math.max(1, Math.round(cam.width * sharp)), h = Math.max(1, Math.round(cam.height * sharp))
    if (canvas.width !== w || canvas.height !== h) (canvas.width = w), (canvas.height = h)
    gl.viewport(0, 0, w, h)
    gl.uniform2f(at.mid, cam.mid[0] * sharp, cam.mid[1] * sharp)
    gl.uniform2f(at.look, cam.view.lon, cam.view.lat)
    gl.uniform2f(at.frame, w, h)
    gl.uniform1f(at.lens, cam.lens * sharp)
    gl.uniform1f(at.far, cam.far)
    gl.uniform1f(at.scale, cam.scale * sharp)
    gl.uniform3fv(at.tint, this.tint)
    gl.uniform4fv(at.state, this.state)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
