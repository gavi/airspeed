// Shared shading functions. The small GLSL translation keeps WebGL2 fallback
// visually matched to the native WebGPU path, including the depth comparison.
const vegetation = ` 
vec3 sway(vec3 p,vec3 a){return p;}
float plantTile(float mat){return 0.;}
`
const common = (mobile, direct) => `
float hash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 q+=vec3(dot(q,q.yzx+vec3(33.33)));
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 a=floor(p);
 vec2 f=fract(p);
 f=f*f*(vec2(3.)-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1.,0.)),f.x),mix(hash(a+vec2(0.,1.)),hash(a+vec2(1.,1.)),f.x),f.y);
}
float fbm(vec2 p){
 return ${mobile ? '.66*noise(p)+.34*noise(2.13*p)' : '.54*noise(p)+.267*noise(2.13*p)+.13*noise(p*4.32)+.063*noise(p*9.12)'};
}
vec3 haze(float sun){
 return mix(vec3(.60,.712,.833),vec3(1.,.881,.718),sun);
}
vec3 atmosphere(vec3 dir){
 vec3 sun=params.sun.xyz;
 float t=params.cam.w;
 float elev=max(0.,dir.y);
 float sd=max(dot(dir,sun),0.);
 float glow=pow(sd,5.);
 vec3 horizon=haze(glow);
 float az=atan2(dir.x,-dir.z);
 vec3 sky=panorama(vec2(.519+az*.159155,max(.006,.461-asin(elev)*.835)));
 sky=mix(sky,horizon,.64*exp(-elev*17.));
 sky=sky*mix(vec3(.93,.951,1.0),vec3(.675,.864,1.039),smoothstep(.031,.29,elev));
 sky=sky*sky;
 sky+=vec3(1.,.732,.428)*(.089*glow+.29*pow(sd,47.)+.96*pow(sd,277.)+3.8*pow(sd,1500.)+24.*smoothstep(.99984,.99993,sd));
 if(dir.y<0.){
  float depth=-params.cam.y/dir.y;
  vec2 p=(params.cam.xz+depth*dir.xz);
  vec2 coord=p*vec2(.146,.147);
  float swell=fbm(coord*.094);
  coord.y+=1.3*swell+.62*noise(coord*vec2(.75,.39));
  coord.x+=coord.y*.19;
  float wave=noise(coord*vec2(.87,2.7)+vec2(0.,t*.26))*.45+noise(coord*vec2(2.11,4.72)-vec2(t*.1,t*.45))*.34;
  wave+=noise(coord*vec2(4.6,9.3)+vec2(t*.42,t*.76))*.21;
  float fleck=noise(vec2(p.x+.16*sin(p.y*2.9+t),p.y)*vec2(2.4,5.8)-t*vec2(.18,.35));
  wave+=(fleck-.5)*.29;
  vec3 sea=mix(vec3(.052,.152,.193),vec3(.13,.315,.397),swell+.13*wave);
  sea+=vec3(.105,.112,.102)*smoothstep(.54,.82,wave);
  sea=mix(sea,vec3(.466,.613,.761),.4*exp(4.*dir.y));
  float refl=pow(max(0.,dot(normalize(dir.xz),normalize(sun.xz))),84.);
  sea+=vec3(1.,.882,.715)*refl*(.18+1.39*smoothstep(.54,.812,wave))*(1.+dir.y);
  sea+=vec3(.52,.48,.44)*smoothstep(.78,.921,wave);
  sky=mix(sea,horizon,exp(dir.y*22.));
  sky=sky*sky+vec3(1.2,.82,.49)*pow(refl,4.)*smoothstep(.65,.83,wave)*smoothstep(-.49,-.16,dir.y);
  sky+=vec3(.072,.045,.029)*glow*exp(dir.y*16.);
  float air=1.-exp(-depth*.00068);
  sky=mix(sky,mix(vec3(.236,.33,.411),vec3(.88,.667,.467),glow),air*.89);
  if(depth<122.){
   vec2 rip=vec2(p.x+.18*sin(3.*p.y+t),p.y+.12*cos(p.x*4.+t));
   float wr=fbm(rip*vec2(2.6,5.1)+vec2(.16*t,.23*t));
   sky=mix(sky,vec3(.012,.079,.112)*(.38+1.1*wr)+vec3(.064,.126,.139)*smoothstep(.62,.83,wr),.86*(1.-smoothstep(12.,122.,depth)));
   if(params.palm.w>.0){
    float age=params.palm.w;
    float foam=fbm(rip*6.5-vec2(.2*t));
    float radial=length(p-params.palm.xy)+.67*(wr-.5)+.31*(foam-.5);
    float reach=.33+1.82*sqrt(age);
    float ring=1.-smoothstep(.015,.228,abs(radial-reach));
    float froth=(1.-smoothstep(reach*.26,reach,radial))*smoothstep(.27,.68,foam);
    float caustic=pow(max(0.,cos(17.*radial-age*4.)),6.)*(1.-smoothstep(.03,1.01,abs(radial-reach)));
    sky+=vec3(.58,.79,.81)*(.73*ring*foam+.94*froth+.16*caustic)*(.99-.38*age);
   }
  }
 }
 return sky;
}

vec4 foliage(vec3 pos,vec3 attr,float lod){return vec4(1.);}
vec3 surface(vec3 pos,vec3 raw,vec3 pigment,vec3 attr,vec2 footprint,float shadow,vec4 leaves){
 vec3 ray=pos-params.cam.xyz;
 float d=length(ray);
 vec3 view=ray/d;
 vec3 sun=params.sun.xyz;
 vec3 n=normalize(raw);
 if(dot(n,view)>0.){n=-n;}
 float mat=attr.x;
 float top=max(.0,n.y);
 float gain=1.;
 vec3 dye=pigment;
 float gloss=0.;
 float hazeLight=pow(max(0.,dot(sun,view)),6.);
 if(mat>14.5){
  float rapids=noise(pos.xz*.89+vec2(0.,params.cam.w*1.8));
  float eddy=fbm(pos.xz*.24+vec2(.1,params.cam.w*.51));
  vec3 river=mix(vec3(.019,.105,.13),vec3(.11,.341,.37),eddy);
  river+=vec3(.45)*smoothstep(.68,.99,rapids*eddy+.39*abs(attr.y));
  return mix(river,vec3(.25,.348,.412),.8*(1.-exp(-d*.0011)));
 }
 if(mat>13.5){return mix(dye*dye,vec3(.35,.46,.57),smoothstep(0.,310.,d));}
 if(mat>12.5){return dye*dye*1.72;}
 if(mat<2.5){
  vec3 k=abs(n);
  k=k*k*k;
  k/=dot(k,vec3(1.));
  float m=max(0.,log2(.061*d));
  vec3 tex=pos*.032;
  vec3 stone=tile(tex.zy,1,m).rgb*k.x+tile(tex.xz,1,m).rgb*k.y+tile(tex.xy,1,m).rgb*k.z;
  vec3 grain=tile(pos.zy*.179,1,m+1.5).rgb*k.x+tile(pos.xz*.179,1,m+1.5).rgb*k.y+tile(pos.xy*.179,1,m+1.5).rgb*k.z;
  stone=mix(grain,stone,smoothstep(2.,27.,d))*.9+.17*grain;
  float crust=fbm(pos.xz*.018+pos.y*vec2(.001,.042));
  float split=fbm(vec2(dot(pos.xz,vec2(.23,.12))+.04*pos.y,pos.y*.033));
  float crag=fbm(vec2(.084*pos.z+.008*pos.y+.083*pos.x,.016*pos.y-.017*pos.z));
  float mineral=noise(pos.xz*.36-vec2(.15*pos.y));
  vec3 rock=(stone*vec3(.95,1.,1.11)+vec3(.04))*dye*(.22+.73*crust+.74*split)*(.43+1.05*crag);
  vec3 ground=tile(pos.xz*.014,4,m-2.).rgb;
  float grass=smoothstep(.44,.94,n.y+.46*(crust-.42));
  if(mat>1.5){grass*=.052;}
  dye=mix(rock,ground*vec3(.59,.78,.66)*(.55+crust*.7),grass);
  dye*=.88+.23*mineral;
  if(d<36.){
    vec3 b=tile(pos.xz*.195,2,m).rgb-vec3(.5);
    n=normalize(n+vec3(b.x,.0,b.y)*.54);
    dye*=.80+.43*noise(pos.xz*14.+pos.yy*3.);
  }
  float snow=smoothstep(662.,765.,pos.y+72.*crust+48.*n.y);
  dye=mix(dye,vec3(.9,.925,.94),snow);
  gain=mix(.47,1.,smoothstep(28.,460.,pos.y))*(.78+.42*crag);
 }else if(mat<4.5||mat>10.5){
  float rim=pow(1.-max(0.,-dot(n,view)),3.);
  gloss=rim*.10;
  gain=1.46;
  if(mat>3.5&&mat<4.5){
   vec3 mirror=reflect(view,n);
   gloss+=.032*smoothstep(-.45,.61,mirror.y)+.44*pow(max(dot(sun,mirror),0.),32.);
  }
  if(mat>10.5){
   dye*=.96+.08*noise(attr.yz*308.)+.024*sin(attr.y*170.+attr.z*13.);
  }
 }else if(mat>5.5){
  float f=fbm(pos.xz*.008+pos.yy*.011);
  float snow=smoothstep(632.,750.,pos.y+147.*(f-.5)+n.y*145.);
  dye=mix(dye,vec3(.85,.9,.95),snow)*(.58+.72*f);
 }
 float ndl=max(0.,dot(n,sun));
 vec3 fill=mix(vec3(.14,.16,.20),vec3(.33,.446,.572),top);
 float cloud=mix(.45,1.,smoothstep(.13,.7,noise(.0021*pos.xz)));
 vec3 c=dye*dye*(fill+vec3(2.95,2.37,1.8)*shadow*cloud*ndl)*gain+vec3(.83,.91,1.)*gloss;
 float fog=1.-exp(-max(.0,d-6.)*.00067);
 float drift=fbm(.003*pos.xz+vec2(.006*params.cam.w,-.0007*pos.y));
 float cloudbase=265.+(drift-.5)*154.;
 float vapor=exp(-abs(pos.y-cloudbase)*.009)*smoothstep(.27,.72,drift)*smoothstep(25.,260.,d);
 vec3 mist=mix(vec3(.255,.37,.471),vec3(.88,.667,.467),hazeLight);
 c=mix(c,mist,.89*fog);
 c=mix(c,vec3(.72,.79,.86),.27*vapor);
 c+=vec3(1.,.68,.43)*hazeLight*min(.074,.00048*d);
 return c;
}
vec4 finishColor(vec3 color,vec2 coord){
 vec2 v=coord*coord;
 float vignette=1.-.163*dot(v,v);
 ${
   direct
     ? `
 vec3 k=max(vec3(0.),color*vignette);
 vec3 hi=max(vec3(0.),k-vec3(.52));
 vec3 c=sqrt(k-hi+hi/(vec3(1.)+hi*2.08));
 ${
   mobile
     ? `
 float lum=dot(c,vec3(.22,.71,.07));
 c=(mix(vec3(lum),c,1.05)-.25)*1.058+.242;
 c+=vec3(.018,.021,.028)*(1.-smoothstep(.0,.33,lum));`
     : ''
 }
 return vec4(c,1.);`
     : 'return vec4(max(vec3(0.),color*vignette),1.);'
 }
}

`
// Convert a restricted set of float/vector declarations to WGSL.
function wg(src) {
  return src
    .replace(
      /(float|vec[234]) (\w+)\(([^)]*)\)\{/g,
      (_, type, id, args) =>
        'fn ' +
        id +
        '(' +
        args
          .split(',')
          .map((a) => a.replace(/(\w+) (\w+)/, '$2:$1'))
          .join(',') +
        ')->' +
        type +
        '{',
    )
    .replace(/(float|vec[234]) (\w+)=/g, 'var $2:$1=')
    .replace(/\bint\(/g, 'i32(')
    .replace(/\bfloat\b/g, 'f32')
    .replace(/\bvec([234])\b/g, 'vec$1f')
}
export const wgsl = (mobile = false) =>
  `
struct Scene {
 view: mat4x4f, light:mat4x4f, cam:vec4f, R:vec4f, U:vec4f, F:vec4f, sun:vec4f, board:vec4f, palm:vec4f, car:vec4f, subject:vec4f
}
@group(0) @binding(0) var<uniform> params:Scene;
@group(0) @binding(1) var shadowTex:texture_depth_2d;
@group(0) @binding(2) var samp:sampler_comparison;
@group(0) @binding(3) var tiles:texture_2d_array<f32>;
@group(0) @binding(4) var linearSamp:sampler;
@group(0) @binding(5) var skyMap:texture_2d<f32>;
fn tile(p:vec2f,i:i32,m:f32)->vec4f{return textureSampleLevel(tiles,linearSamp,p,i,m${mobile ? '-1.' : ''});}
fn panorama(p:vec2f)->vec3f{return textureSampleLevel(skyMap,linearSamp,p,0.).rgb;}
` +
  wg(vegetation) +
  `
struct Vertex {
 @location(0) p:vec3f, @location(1) n:vec3f, @location(2) c:vec3f, @location(3) a:vec3f
}
struct Varying {
 @builtin(position) clip:vec4f,@location(0) p:vec3f,@location(1) n:vec3f,@location(2) c:vec3f,@location(3) a:vec3f
}
struct DepthVertex { @builtin(position) clip:vec4f, @location(0) a:vec3f }
@vertex fn vsShadow(v:Vertex)->DepthVertex {
 return DepthVertex(params.light*vec4f(sway(v.p,v.a),1.),v.a);
}
@fragment fn fsShadow(v:DepthVertex){
 if(v.a.x>6.5&&v.a.x<9.5){
  if(tile(v.a.yz,i32(plantTile(v.a.x)),2.).a<.37){discard;}
 }
}
@vertex fn vs(v:Vertex)->Varying {
 let pos=sway(v.p,v.a);
 return Varying(params.view*vec4f(pos,1.),pos,v.n,v.c,v.a);
}
@vertex fn vsSky(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
 return vec4f(f32((i<<1u)&2u)*2.-1., f32(i&2u)*2.-1.,1.,1.);
}
` +
  wg(common(mobile, mobile)) +
  `
fn screen(p:vec4f)->vec2f {
 return p.xy*vec2f(2./params.R.w,-2./params.U.w)+vec2f(-1.,1.);
}
@fragment fn fsSky(@builtin(position) p:vec4f)->@location(0) vec4f {
 let uv=screen(p);
 let ray=normalize(params.F.xyz+params.R.xyz*uv.x+params.U.xyz*uv.y);
 return vec4f(finishColor(atmosphere(ray),uv).rgb,${mobile ? '1.' : '14.'});
}
// Encode cutout coverage in the four MSAA samples. Alpha stores log depth.
${mobile ? '' : 'struct SurfaceOut { @location(0) color:vec4f, @builtin(sample_mask) mask:u32 }'}
@fragment fn fs(v:Varying)->${mobile ? '@location(0) vec4f' : 'SurfaceOut'} {
 let wd=fwidth(v.a.yz);
 if(v.p.y < 0. || (v.a.x>13.1 && v.a.x<13.4 && distance(v.p,params.cam.xyz)<13.)){discard;}
 let leaves=foliage(v.p,v.a,max(0.,log2(max(.001,max(wd.x,wd.y))*660.)));
 ${mobile ? 'if(leaves.a<.46){discard;}' : 'let count=u32(leaves.a*4.+.5); if(count==0u){discard;}'}
 let p=(params.light*vec4f(v.p,1.)).xyz;
 let uv=p.xy*vec2f(.5,-.5)+vec2f(.5);
 let bias=.00024+.00073*(1.-abs(dot(v.n,params.sun.xyz)));
 let z=p.z-bias;
 ${
   mobile
     ? 'let s=textureSampleCompareLevel(shadowTex,samp,uv,z);'
     : ` let off=vec2f(.00036,.00015);
 let s=(textureSampleCompareLevel(shadowTex,samp,uv+off,z)+textureSampleCompareLevel(shadowTex,samp,uv-off,z)+textureSampleCompareLevel(shadowTex,samp,uv+vec2f(-off.y,off.x),z)+textureSampleCompareLevel(shadowTex,samp,uv+vec2f(off.y,-off.x),z))*.25;
`
 }
 let shadow=mix(s,1.,smoothstep(.87,.995,max(abs(p.x),abs(p.y))));
 let c=surface(v.p,v.n,v.c,v.a,wd,shadow,leaves);
 ${
   mobile
     ? 'return finishColor(c,screen(v.clip));'
     : `
 let coverage=array<u32,5>(0u,1u,9u,13u,15u);
 return SurfaceOut(vec4f(finishColor(c,screen(v.clip)).rgb,log2(1.+distance(v.p,params.cam.xyz))),coverage[count]);`
 }
}
`
const header =
  `#version 300 es
precision highp float;
precision highp sampler2DShadow;
layout(std140) uniform Scene {
 mat4 view; mat4 light; vec4 cam; vec4 R; vec4 U; vec4 F; vec4 sun; vec4 board; vec4 palm; vec4 car; vec4 subject;
}params;
` + vegetation
export const glsl = (mobile = false) =>
  ['shadow', 'main', 'sky'].map((name, i) => [
    header +
      `
 layout(location=0)in vec3 pos;layout(location=1)in vec3 nor;layout(location=2)in vec3 color;layout(location=3)in vec3 attr;
 out vec3 p,n,c,a;
 void main(){` +
      [
        'gl_Position=params.light*vec4(sway(pos,attr),1.);a=attr;',
        'p=sway(pos,attr);gl_Position=params.view*vec4(p,1.);n=nor;c=color;a=attr;',
        'gl_Position=vec4(float((gl_VertexID<<1)&2)*2.-1.,float(gl_VertexID&2)*2.-1.,1.,1.);',
      ][i] +
      '}',
    header +
      `
 uniform sampler2DShadow tex;
 uniform highp sampler2DArray tiles;
 uniform sampler2D skyMap;
 vec4 tile(vec2 p,int i,float m){return textureLod(tiles,vec3(p,float(i)),m${mobile ? '-1.' : ''});}
 vec3 panorama(vec2 p){return textureLod(skyMap,p,0.).rgb;}
 float atan2(float x,float y){return atan(x,y);}
 in vec3 p,n,c,a;
 out vec4 frag;
 ` +
      common(mobile, true) +
      `
 void main(){
 vec2 coord=2.*gl_FragCoord.xy/vec2(params.R.w,params.U.w)-1.;` +
      [
        'if(a.x>6.5&&a.x<9.5&&tile(a.yz,int(plantTile(a.x)),2.).a<.37)discard;',
        `vec3 q=(params.light*vec4(p,1.)).xyz;
 float bias=.00024+.00073*(1.-abs(dot(n,params.sun.xyz)));
 float s=texture(tex,q*.5+vec3(.5,.5,.5-bias));
 float shadow=mix(s,1.,smoothstep(.87,.995,max(abs(q.x),abs(q.y))));
 vec2 wd=fwidth(a.yz);if(p.y<0. || (a.x>13.1 && a.x<13.4 && distance(p,params.cam.xyz)<13.))discard;vec4 leaves=foliage(p,a,max(0.,log2(max(.001,max(wd.x,wd.y))*660.)));
 if(leaves.a<.46)discard;
 frag=finishColor(surface(p,n,c,a,wd,shadow,leaves),coord);`,
        'frag=finishColor(atmosphere(normalize(params.F.xyz+params.R.xyz*coord.x+params.U.xyz*coord.y)),coord);',
      ][i] +
      '}',
  ])
