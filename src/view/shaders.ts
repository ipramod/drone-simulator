import { slopeX, slopeZ, span } from "./shadowMap";
import { armX, armZ } from "./drone";

export const vertex = `
precision highp float;
in vec3 position;
in vec3 pigment;
in float kind;
uniform vec3 eye;
uniform vec4 aircraft;
uniform vec4 attitude;
// Seconds since impact, body drop, ground clearance and normal impact speed.
uniform vec4 crash;
uniform int brokenArms;
uniform vec4 view;
uniform vec4 environment;
out vec3 col;
out vec3 ray;
out vec3 world;
flat out int surface;
mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
void main(){
  surface = int(kind+.5);
  vec3 p=position;
  col=pigment;
  if (surface==1) p+=eye;
  if ((surface>=5 && surface<=8) || surface==3){
    if(view.w>.5 && surface<=6){gl_Position=vec4(0.,0.,-3.,1.);return;}
    if(surface==6 || surface==8){
      vec2 hub=sign(p.xz)*vec2(${armX},${armZ});
      p.xz=hub+turn(sign(hub.x*hub.y)*attitude.w+sign(hub.x)*.21+sign(hub.y)*.36)*(p.xz-hub);
    }
    float part=floor(fract(kind)*16.+.5);
    if(part>0. && (brokenArms & (1 << (int(part)-1))) != 0){
      // Rotate each complete arm around its motor, including blades and shadow.
      vec2 side=vec2(mod(part-1.,2.)*2.-1.,part>2. ? 1. : -1.);
      vec3 hub=vec3(side.x*${armX},.34,side.y*${armZ});
      float t=crash.x;
      float lift=1.1+.29*part;
      float height=.34+crash.y+lift*t-4.905*t*t;
      float travel=(1.-exp(-3.4*t))*min(1.12,.34+.062*crash.w);
      float tumble=(1.-exp(-4.*t))*(3.+.83*part);
      p-=hub;
      p.xy=turn(side.x*tumble)*p.xy;
      p.zy=turn(side.y*tumble*.7)*p.zy;
      p.xz+=hub.xz+side*travel*vec2(.9,.7);
      p.y+=max(.18-crash.z,height);
      p.y=max(.018-crash.z,p.y);
      col*=.74;
    }else{
      p.y-=.28;
      p.xy=turn(attitude.z)*p.xy;
      p.zy=turn(-attitude.y)*p.zy;
      p.y+=.28;
    }
    p.xz=turn(attitude.x)*p.xz;
    p+=aircraft.xyz;
    if(surface==7 || surface==8){
      p.xz+=vec2(.58,-.4)*p.y;
      p.y=aircraft.w+.038;
      if(aircraft.y-aircraft.w>3.3 || length(aircraft.xz)>2.0) {
        gl_Position=vec4(0.,0.,-3.,1.);return;
      }
    }

  }
  world=p;
  ray=p-eye;
  vec3 v=ray;
  v.xz=turn(-environment.x)*v.xz;
  if(view.w>1.5){
    v.zy=turn(attitude.y)*v.zy;
    v.xy=turn(-attitude.z)*v.xy;
  }
  v.yz=turn(view.y)*v.yz;
  float depth=-v.z;
  float focal=min(1.86,2.25*view.x)*environment.y;
  gl_Position=vec4(v.x*focal/view.x,v.y*focal,depth*1.000034-.08000246,depth);
  if(surface==1)gl_Position.z=depth;
}`;

export const fragment = `
precision highp float;
in vec3 col;
in vec3 ray;
in vec3 world;
flat in int surface;
uniform vec4 view;
uniform vec4 environment;
uniform sampler2D shade;
out vec4 pixel;

float hash(vec2 p){
  vec3 p3 = fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}

void main(){
  // Preserve centimetre-scale separation across a kilometre of scenery.
  // Reciprocal clip W gives the same forward distance on adjacent triangles.
  gl_FragDepth = surface==1 ? 1. : log2(1. + 1. / gl_FragCoord.w) / log2(2401.);
  float night = view.z;
  vec3 dir=normalize(ray);
  float dist=length(ray);
  vec3 horizon=mix(vec3(.91,.95,.99),vec3(.17,.23,.37),night);
  vec3 zenith=mix(vec3(.215,.634,.945),vec3(.018,.03,.093),night);
  horizon=mix(horizon,vec3(1.,.59,.32),environment.z);
  zenith=mix(zenith,vec3(.32,.23,.53),environment.z);
  zenith=mix(zenith,horizon,environment.w*.84);
  float gradient=pow(clamp(dir.y*1.65,0.,1.),.63);
  vec3 sky=mix(horizon,zenith,gradient);
  vec3 color=col;
  if(surface==1) {
    color=sky;
    vec2 st=dir.xy*500.+dir.z*100.;
    if (hash(floor(st))>.998 && dir.y>.09) color+=night*.8*(1.-smoothstep(.0,.48,length(fract(st)-.5)));
    float sun=length(dir-normalize(vec3(-.275,.264-.17*environment.z,-1.)));
    color+=mix(vec3(.48,.29,.09),vec3(.1,.2,.29),night)*.6*exp(-sun*9.);
    if(sun<.03)color=vec3(1.,.98,.86);
  } else {
    if(surface==11) {
      // Project window bays directly on upright faces, leaving roofs solid.
      vec3 normal = cross(dFdx(world), dFdy(world));
      if(abs(normal.y)<max(abs(normal.x),abs(normal.z))) {
        vec2 grid=vec2((world.x+world.z)/2.5,world.y/3.);
        vec2 bay=abs(fract(grid)-.5);
        vec2 aa=clamp(.6*fwidth(grid),vec2(.002),vec2(.38));
        float farFade=smoothstep(.15,.37,max(aa.x,aa.y));
        float lit=mix(step(.66,hash(floor(grid)+floor(world.z*.1))),.34,farFade);
        vec3 glass=mix(vec3(.17,.29,.38),vec3(.44,.64,.76),col.b);
        glass=mix(glass,vec3(3.8,2.0,.47),night*lit);
        float line=smoothstep(.46-aa.y,.46+aa.y,bay.y);
        vec2 edge=1.-smoothstep(vec2(.31,.29)-aa,vec2(.31,.29)+aa,bay);
        color=mix(color*(1.-line*.15),glass,mix(edge.x*edge.y,.36,farFade));
      }
    }
    if(surface==12) {
      // Paint the road, footpaths and promenade on one surface, so no
      // overlapping ground polygons compete for a depth value as the eye moves.
      vec2 lane=abs(mod(world.xz+12.,24.)-12.);
      vec2 aa=clamp(fwidth(world.xz)*.55,vec2(.005),vec2(1.5));
      vec2 stripe=1.-smoothstep(vec2(.105)-aa,vec2(.105)+aa,lane);
      float dash=abs(mod(world.x+world.z,6.)-1.5);
      float width=clamp(fwidth(world.x+world.z),.005,1.5);
      float mark=(1.-smoothstep(1.5-width,1.5+width,dash))*max(stripe.x,stripe.y);
      if(max(lane.x,lane.y)>3.)color=mix(color,vec3(.99,.92,.74),mark*(1.-smoothstep(55.,135.,dist)));
      vec2 path=smoothstep(vec2(2.5)-aa,vec2(2.5)+aa,lane);
      color=mix(color,vec3(.83,.8,.76),path.x*path.y);
      if(abs(world.x-12.)<34. && abs(world.z+36.)<58.) {
        color=vec3(.49,.64,.34);
        if(abs(world.x)<7.5)color=vec3(.85,.81,.75);
        if(abs(world.z+46.)<6.)color=vec3(.89,.84,.73);
      }
    }
    if(surface==0 || surface==11 || surface==12) {
      vec2 uv=(world.xz+world.y*vec2(${slopeX},${slopeZ}))/${span}.0+.5;
      float weight=1.-smoothstep(.455,.495,max(abs(uv.x-.5),abs(uv.y-.5)));
      float height=texture(shade,uv).r*255./16.-4.;
      float cover=smoothstep(.145,.38,height-world.y);
      color*=mix(vec3(1.),vec3(.61,.71,.82),weight*cover*(1.-night*.65));
    }
    if(surface==2) {
      float waterline=sin(world.z*14.+sin(world.x*3.3))+sin(world.z*1.3+world.x*.42);
      color=mix(vec3(.135,.585,.725),vec3(.22,.8,.775),clamp(.65+waterline*.055-world.z*-.006,0.,1.));
      color+=vec3(.075)*smoothstep(1.58,1.92,waterline);
    }
    if(surface==4)color=mix(vec3(.69,.82,.94),vec3(1.,1.,1.),smoothstep(.69,.96,col.r));
    if(surface==10)color+=.045*(hash(floor(world.xz*470.))-.5);
    color=mix(color,color*vec3(.26,.36,.59)+vec3(.006,.012,.04),night);
    if(surface==13)color=mix(color,col,.48);
    if(surface==3)color=col*1.15;
    if(surface==9)color=mix(color,vec3(1.,.75,.31),night);
    if (surface==7 || surface==8) {
      if(length(world.xz)>1.93)discard;
      if(abs(world.z)<.86 && (abs(abs(world.x)-.47)<.136 || (abs(world.x)<.35 && abs(world.z)<.13))) color=vec3(.48,.52,.55);
      else color=vec3(.12,.16,.2);
    }
    color*=mix(vec3(1.),vec3(1.06,.72,.55),environment.z);
    float fog=1.-exp(-dist*(.00193+environment.w*.043));
    if(surface==4)fog=.13+environment.w*.8;
    if(surface==3 || surface==5 || surface==6)fog=0.;
    color=mix(color,mix(sky,horizon,.46),fog);
  }
  pixel=vec4(color,1.);
}`;
