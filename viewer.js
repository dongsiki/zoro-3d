"use strict";
(() => {
const $=id=>document.getElementById(id);
const canvas=$('frame'), yawUI=$('yaw'), play=$('play'), wireBtn=$('wire');
const presets=[...document.querySelectorAll('[data-view]')];
const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
const fail=msg=>{const el=$('error');el.textContent=msg;el.hidden=false;$('loading').hidden=true;};
const wrap=a=>(a%360+360)%360, clamp=(a,l,h)=>Math.min(h,Math.max(l,a));
const config=new URLSearchParams(location.search);
if(config.has('plate')) document.body.classList.add('plate');
if(!gl){fail('WebGL 2를 켜고 새로고침해 주세요. Chrome에서 그래픽 가속 설정을 확인하실 수 있습니다.');return;}
const vertMesh='#version 300 es\n'+String.raw`
precision highp float;
layout(location=0) in vec3 basis;
layout(location=1) in vec3 fromKey;
layout(location=2) in vec3 toKey;
layout(location=3) in vec4 pigment;
uniform vec2 yaw,tilt,size;
uniform float blend,zoom;
out vec4 paint;
void main(){
 vec3 p=(basis+mix(fromKey,toKey,blend))*1000.;
 float eye=dot(p.xz,yaw.yx);
 vec2 q=vec2(dot(p.xz,vec2(yaw.x,-yaw.y)),dot(vec2(p.y+56.,eye),vec2(tilt.x,-tilt.y)));
 float d=dot(vec2(p.y+56.,eye),tilt.yx);
 gl_Position=vec4(2.*q*zoom/size,-d/600.,1.);
 paint=pigment;
}`;
const fragMesh='#version 300 es\n'+String.raw`
precision highp float;
in vec4 paint;
out vec4 outColor;
uniform bool wire;
void main(){
 outColor=wire ? vec4(.068,.12,.16,.69):paint;
}`;
const vertScreen='#version 300 es\n'+String.raw`
void main(){
 vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 gl_Position=vec4(p,0.,1.);
}`;
const fragScreen='#version 300 es\n'+String.raw`
precision highp float;
precision highp sampler2D;
uniform sampler2D albedo,ztex;
uniform float scale;
uniform bool wire;
out vec4 outColor;
int id(ivec2 p){return int(round(255.*texelFetch(albedo,clamp(p,ivec2(0),textureSize(albedo,0)-1),0).a));}
float z(ivec2 p){return texelFetch(ztex,clamp(p,ivec2(0),textureSize(ztex,0)-1),0).r;}
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy);
 vec4 base=texelFetch(albedo,p,0);
 const vec3 background=vec3(78.,103.,150.)/255.;
 if(base.a<.002){outColor=vec4(background,1.);return;}
 int family=int(round(base.a*255.));
 bool hair=family==2 || family==6;
 bool coat=family==3 || family==7;
 bool gold=family==4;
 float radius=(hair?1.52:coat?1.87:gold?1.05:1.90)*scale;
 int s=max(1,int(round(radius)));
 ivec2 X=ivec2(s,0),Y=X.yx;
 float c=z(p),l=z(p-X),r=z(p+X),u=z(p+Y),d=z(p-Y);
 float delta=max(max(l,r),max(u,d))-c;
 float span=max(abs(l-r),abs(u-d))*1200.;
 float lap=max(0.,max(l+r-2.*c,u+d-2.*c))*1200.;
 float strength=smoothstep(8.,19.,lap)*step(.001,delta);
 bool silhouette=max(max(l,r),max(u,d))>.99;
 if(silhouette) strength=1.;
 if(hair && !silhouette)strength=0.;
 if(coat && !silhouette)strength*=smoothstep(42.,110.,lap);
 if(family==5 && !silhouette)strength=0.;
 if(family==1 && !silhouette)strength*=smoothstep(13.,26.,lap);
 if(gold){
  strength=smoothstep(2.,6.,span)*step(.0003,delta);
  if(id(p-X)!=4 || id(p+X)!=4 || id(p-Y)!=4 || id(p+Y)!=4)strength=1.;
 }
 if(family==2 && !silhouette){
  int t=max(1,int(round(.87*scale)));
  ivec2 A=ivec2(t,0),B=A.yx;
  if(id(p-A)==1 || id(p+A)==1 || id(p-B)==1 || id(p+B)==1)strength=1.;
 }
 
 vec3 ink=hair?vec3(.084,.149,.09):coat?vec3(.046,.089,.077):gold?vec3(.116,.074,.046):vec3(.105,.063,.068);
 outColor=vec4(mix(base.rgb,ink,strength*(wire?.28:.98)),1.);
}`;
// Resolve the discontinuities in the ink pass after, never before, interpreting
// the 8-bit pigment families. Horizontal and vertical lines keep their contrast.
const fragResolve='#version 300 es\n'+String.raw`
precision highp float;
precision highp sampler2D;
uniform sampler2D colorInk;
out vec4 outColor;
float light(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){
 vec2 d=1./vec2(textureSize(colorInk,0));
 vec2 uv=gl_FragCoord.xy*d;
 vec3 m=texture(colorInk,uv).rgb;
 vec3 w=textureOffset(colorInk,uv,ivec2(-1,0)).rgb;
 vec3 e=textureOffset(colorInk,uv,ivec2(1,0)).rgb;
 vec3 n=textureOffset(colorInk,uv,ivec2(0,1)).rgb;
 vec3 s=textureOffset(colorInk,uv,ivec2(0,-1)).rgb;
 float a=light(m),b=light(w),c=light(e),f=light(n),g=light(s);
 float lo=min(a,min(min(b,c),min(f,g))),hi=max(a,max(max(b,c),max(f,g)));
 if(hi-lo<max(.024,.082*hi)){outColor=vec4(m,1.);return;}
 float nw=light(textureOffset(colorInk,uv,ivec2(-1,1)).rgb);
 float ne=light(textureOffset(colorInk,uv,ivec2(1,1)).rgb);
 float sw=light(textureOffset(colorInk,uv,ivec2(-1,-1)).rgb);
 float se=light(textureOffset(colorInk,uv,ivec2(1,-1)).rgb);
 vec2 grad=vec2(ne+se-nw-sw+2.*(c-b),nw+ne-sw-se+2.*(f-g));
 vec2 tangent=vec2(-grad.y,grad.x)/max(.15,max(abs(grad.x),abs(grad.y)));
 vec2 v=tangent*d;
 vec3 p=.5*(texture(colorInk,uv-v*.56).rgb+texture(colorInk,uv+v*.56).rgb);
 vec3 q=.5*p+.25*(texture(colorInk,uv-v*1.46).rgb+texture(colorInk,uv+v*1.46).rgb);
 bool fine=length(grad)<1.38*(hi-lo);
 if(light(q)<lo || light(q)>hi || abs(light(q)-a)>.48*(hi-lo))q=p;
 float bevel=smoothstep(.03,.58,min(abs(tangent.x),abs(tangent.y)));
 vec3 smoothInk=mix(m,q,(.65+.23*bevel)*(fine?.31:1.));
 vec3 mean=(w+e+n+s)*.25;
 outColor=vec4(mix(smoothInk,mean,fine?.115:.19),1.);
}`;
function program(v,f){
 const p=gl.createProgram();
 for (const [type,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(p,shader);
 }
 gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const uniforms={};
 for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
  let u=gl.getActiveUniform(p,i);uniforms[u.name]=gl.getUniformLocation(p,u.name);
 }
 return {p,...uniforms};
}
function buffer(array,type=gl.ARRAY_BUFFER){
 const b=gl.createBuffer();gl.bindBuffer(type,b);gl.bufferData(type,array,gl.STATIC_DRAW);return b;
}
function attr(slot,b,n=3,type=gl.FLOAT,norm=false){
 gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,n,type,norm,0,0);
}
function geometry(){
 // Local, uncompressed Blender glTF 2.0. No fetch, inline images or network dependencies.
 const data=Uint8Array.fromBase64 ? Uint8Array.fromBase64(window.ZORO_MESH) : Uint8Array.from(atob(window.ZORO_MESH),x=>x.charCodeAt(0));
 delete window.ZORO_MESH;
 const dv=new DataView(data.buffer);
 if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(4,true)!==2) throw Error('GLB header');
 const n=dv.getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(data.subarray(20,20+n)));
 function view(i){
  const a=doc.accessors[i],b=doc.bufferViews[a.bufferView],T=({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
  if(a.sparse||b.byteStride||!T)throw Error('Unexpected layout');
  return new T(data.buffer,n+28+(b.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
 }
 const prim=doc.meshes.flatMap(m=>m.primitives),count=(p)=>doc.accessors[p.attributes.POSITION].count;
 const nV=prim.reduce((n,p)=>n+count(p),0),nI=prim.reduce((n,p)=>n+doc.accessors[p.indices].count,0);
 const pos=new Float32Array(nV*3),col=new Uint8Array(nV*4),indices=new Uint32Array(nI);
 const angles=doc.asset.extras.angles;
 const keys=angles.map(()=>new Float32Array(nV*3));
 let offset=0,index=0;
 for(let p of prim){
  const m=doc.materials[p.material],c=m.extras.pigment.match(/../g).map(d=>parseInt(d,16));
  pos.set(view(p.attributes.POSITION),offset*3);
  const rgb=[...c,m.extras.ink];
  for(let j=0;j<count(p);j++)col.set(rgb,(offset+j)*4);
  for(let i of view(p.indices))indices[index++]=i+offset;
  keys.forEach((key,i)=>key.set(view(p.targets[i].POSITION),offset*3));
  offset+=count(p);
 }
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 attr(0,buffer(pos));attr(3,buffer(col),4,gl.UNSIGNED_BYTE,true);
 const keyBuffers=keys.map(k=>buffer(k)),tri=buffer(indices,gl.ELEMENT_ARRAY_BUFFER);
 const lines=new Uint32Array(nI*2);
 for(let i=0,j=0;i<nI;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2];
  lines[j++]=a;lines[j++]=b;lines[j++]=b;lines[j++]=c;lines[j++]=c;lines[j++]=a;
 }
 const edge=buffer(lines,gl.ELEMENT_ARRAY_BUFFER);gl.bindVertexArray(null);
 return {vao,keyBuffers,tri,edge,nV,nI,angles};
}
function start(){
 const m=geometry(),mesh=program(vertMesh,fragMesh),screen=program(vertScreen,fragScreen);
 const resolve=program(vertScreen,fragResolve),inkTarget=gl.createFramebuffer(),inkColor=gl.createTexture();
 const fbo=gl.createFramebuffer(),textures=[gl.createTexture(),gl.createTexture()];
 let yaw=0,tilt=0,zoom=1,wire=false,spin=false,dirty=true,frames=0,last=0,raf=0;
 let size=[512,622],weights;
 const plate=document.body.classList.contains('plate');
 function resize(){
  const {width:w,height:h}=canvas.getBoundingClientRect();
  if(!w||!h)return;
  const k=Math.min(plate?2.5:2,Math.sqrt(4200000/(w*h)));
  const W=canvas.width=Math.max(1,Math.round(w*k)),H=canvas.height=Math.max(1,Math.round(h*k));
  const unit=Math.min(W/498,H/622);
  size=[W/unit,H/unit];
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  textures.forEach((tex,i)=>{
   gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);
   for(let key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
   for(let key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,i?gl.DEPTH_COMPONENT24:gl.RGBA8,W,H,0,i?gl.DEPTH_COMPONENT:gl.RGBA,i?gl.UNSIGNED_INT:gl.UNSIGNED_BYTE,null);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,i?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  });
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer incomplete');
  gl.bindFramebuffer(gl.FRAMEBUFFER,inkTarget);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,inkColor);
  for(let key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  for(let key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,inkColor,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Ink framebuffer incomplete');
  gl.viewport(0,0,W,H);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  draw();
 }
 function draw(){
  const a=wrap(yaw),rad=Math.PI/180;
  let i=m.angles.findLastIndex(v=>v<=a),j=(i+1)%6;
  let t=(a-m.angles[i])/((j===0?360:m.angles[j])-m.angles[i]);t=t*t*(3-2*t);
  weights=[i,j,t];
  gl.bindVertexArray(m.vao);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(mesh.p);
  gl.uniform2f(mesh.yaw,Math.cos(a*rad),Math.sin(a*rad));gl.uniform2f(mesh.tilt,Math.cos(tilt*rad),Math.sin(tilt*rad));
  gl.uniform2fv(mesh.size,size);const headroom=clamp((Math.abs(tilt)-10)/(tilt<0?14:15),0,1);
  const fit=1-(tilt<0?.036:.074)*headroom*headroom*(3-2*headroom);
  gl.uniform1f(mesh.blend,t);gl.uniform1f(mesh.zoom,zoom*fit);gl.uniform1i(mesh.wire,0);
  attr(1,m.keyBuffers[i]);attr(2,m.keyBuffers[j]);
  if(wire){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);}
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.tri);gl.drawElements(gl.TRIANGLES,m.nI,gl.UNSIGNED_INT,0);
  if(wire){
   gl.disable(gl.POLYGON_OFFSET_FILL);gl.depthFunc(gl.LEQUAL);gl.uniform1i(mesh.wire,1);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.edge);gl.drawElements(gl.LINES,m.nI*2,gl.UNSIGNED_INT,0);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,inkTarget);gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);gl.useProgram(screen.p);
  gl.uniform1i(screen.albedo,0);gl.uniform1i(screen.ztex,1);gl.uniform1i(screen.wire,wire);
  gl.uniform1f(screen.scale,canvas.height/size[1]*Math.pow(zoom,.66));gl.drawArrays(gl.TRIANGLES,0,3);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.useProgram(resolve.p);
  gl.uniform1i(resolve.colorInk,2);gl.drawArrays(gl.TRIANGLES,0,3);
  let deg=wrap(Math.round(a))+'°';
  if(yawUI.textContent!==deg)yawUI.textContent=deg;
  for(const b of presets){
   const on=Math.abs(wrap(a-Number(b.dataset.view)+180)-180)<.5;
   if(b.ariaPressed!==String(on))b.ariaPressed=String(on);
  }
  $('magnify').textContent=Math.round(zoom*100)+'%';frames++;dirty=false;
 }
 function tick(t){
  raf=0;if(spin&&last){yaw=wrap(yaw+Math.min(64,t-last)*.026);}
  if(spin||dirty)draw();
  last=t;if(spin)raf=requestAnimationFrame(tick);
 }
 function redraw(){dirty=true;if(!raf)raf=requestAnimationFrame(tick);}
 function spinSet(value){spin=value;last=0;play.ariaPressed=String(spin);$('playText').textContent=spin?'회전 정지':'자동 회전';redraw();}
 function setPose(a,e=0,k=zoom){spinSet(false);yaw=wrap(a);tilt=clamp(e,-24,25);zoom=clamp(k,.58,2.6);redraw();}
 const toggleWire=()=>{wire=!wire;wireBtn.ariaPressed=String(wire);redraw();};
 const scale=f=>{zoom=clamp(zoom*f,.58,2.6);redraw();};
 presets.forEach(b=>b.onclick=()=>setPose(+b.dataset.view));
 play.onclick=()=>spinSet(!spin);wireBtn.onclick=toggleWire;
 $('reset').onclick=()=>setPose(0,0,1);$('minus').onclick=()=>scale(1/1.16);$('plus').onclick=()=>scale(1.16);
 canvas.ondblclick=$('reset').onclick;
 const points=new Map();
 const span=()=>{const [u,v]=[...points.values()];return Math.hypot(u[0]-v[0],u[1]-v[1]);};
 canvas.onpointerdown=e=>{
  spinSet(false);points.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId);canvas.classList.add('held');
 };
 canvas.onpointermove=e=>{
  const q=points.get(e.pointerId);if(!q)return;
  let d=points.size===2?span():0;
  points.set(e.pointerId,[e.clientX,e.clientY]);
  if(points.size===2){if(d>4)scale(span()/d);}
  else{yaw=wrap(yaw-(e.clientX-q[0])*245/Math.min(canvas.clientWidth,canvas.clientHeight));tilt=clamp(tilt+(e.clientY-q[1])*.15,-24,25);}
  redraw();
 };
 canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{points.delete(e.pointerId);if(!points.size)canvas.classList.remove('held');};
 canvas.addEventListener('wheel',e=>{e.preventDefault();scale(Math.exp(-.0012*e.deltaY));},{passive:false});
 window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key===' '&&e.target.closest('button'))return;
  const action={'ArrowLeft':()=>setPose(yaw-5,tilt),'ArrowRight':()=>setPose(yaw+5,tilt),'ArrowUp':()=>setPose(yaw,tilt+3),'ArrowDown':()=>setPose(yaw,tilt-3),' ':play.onclick,'=':()=>scale(1.1),'+':()=>scale(1.1),'-':()=>scale(1/1.1),w:toggleWire,r:$('reset').onclick,Home:$('reset').onclick}[e.key];
  if(action){action();e.preventDefault();}
 });
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();spinSet(false);fail('그래픽 연결이 끊겼습니다. 페이지를 다시 열어 주세요.');});
 window.zoro={pose:(a,e=0,z=1)=>{setPose(a,e,z);draw();},info:()=>({yaw,tilt,zoom,spin,wire,frames,weights,triangles:m.nI/3,vertices:m.nV,glError:gl.getError(),contextLost:gl.isContextLost(),size:[canvas.width,canvas.height]})};
 resize();new ResizeObserver(resize).observe(canvas);$('loading').hidden=true;
}
try{start();}catch(err){fail('모델을 읽을 수 없습니다. web 폴더의 geometry.js 파일을 확인해 주세요.');console.error(err);}
})();
