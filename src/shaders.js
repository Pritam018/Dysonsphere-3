export const NOISE = /* glsl */`
float hash3(vec3 p){p=fract(p*0.3183099+vec3(.1,.2,.3));p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vnoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=0.5,s=0.0;for(int i=0;i<5;i++){s+=a*vnoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=0.5;}return s;}
`;

export const sunVert = /* glsl */`
varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=-mv.xyz;
 gl_Position=projectionMatrix*mv; }`;

export const sunFrag = /* glsl */`
uniform float time; varying vec3 vP; varying vec3 vN; varying vec3 vV;
${NOISE}
void main(){
 vec3 p=normalize(vP);
 vec3 w=vec3(fbm(p*3.0+time*0.04),fbm(p*3.0+5.2-time*0.035),fbm(p*3.0+9.1+time*0.03));
 float big=fbm(p*4.0+w*2.4);
 float fil=1.0-abs(fbm(p*9.0+w*3.0+time*0.06)*2.0-1.0);          // bright magnetic filaments
 float gran=vnoise(p*70.0+w*4.0+time*0.5)*0.6+vnoise(p*150.0-time*0.7)*0.4; // convection granules
 float heat=big*0.85+pow(fil,5.0)*0.42+(gran-0.5)*0.34;
 float spot=1.0-smoothstep(0.22,0.34,fbm(p*2.6+w+17.0));
 vec3 c=mix(vec3(0.36,0.035,0.001),vec3(1.25,0.30,0.012),smoothstep(0.22,0.55,heat));
 c=mix(c,vec3(2.0,0.76,0.075),smoothstep(0.5,0.76,heat));
 c=mix(c,vec3(3.5,1.95,0.55),smoothstep(0.74,1.02,heat));
 c=mix(c,vec3(0.22,0.03,0.0),spot*0.8);
 float mu=clamp(dot(normalize(vN),normalize(vV)),0.0,1.0);
 c*=0.55+0.6*pow(mu,0.45);                                       // limb darkening
 c+=vec3(2.2,0.65,0.06)*pow(1.0-mu,3.0);                         // chromosphere rim
 gl_FragColor=vec4(c,1.0);
}`;

export const uvVert = /* glsl */`
varying vec2 vUv;
void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;

export const coronaFrag = /* glsl */`
uniform float time; uniform float size; varying vec2 vUv;
${NOISE}
void main(){
 vec2 q=(vUv-0.5)*size; float d=length(q); vec2 n=q/max(d,0.001);
 float x=max(d-9.9,0.0);
 float s=fbm(vec3(n*5.0,d*0.16-time*0.18));
 float s2=fbm(vec3(n*16.0,d*0.4-time*0.35));
 float glow=exp(-x*0.75)*(0.45+1.1*s*s2*2.0)+exp(-x*0.22)*0.10*(0.4+s);
 glow*=(1.0-smoothstep(size*0.3,size*0.5,d))*smoothstep(8.5,10.0,d);
 gl_FragColor=vec4(vec3(1.5,0.55,0.11)*glow,1.0);
}`;

export const promFrag = /* glsl */`
uniform float time; uniform float phase; varying vec2 vUv;
${NOISE}
void main(){
 float n=fbm(vec3(vUv.x*14.0-time*0.7+phase,vUv.y*6.2831,time*0.15));
 float a=smoothstep(0.36,0.75,n)*sin(vUv.x*3.14159);
 gl_FragColor=vec4(vec3(2.6,0.75,0.08)*a,1.0);
}`;

export const skyVert = /* glsl */`
varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;

export const skyFrag = /* glsl */`
varying vec3 vD;
${NOISE}
void main(){
 vec3 d=normalize(vD);
 vec3 axis=normalize(vec3(0.35,0.85,-0.4));
 float band=exp(-pow(dot(d,axis)*3.2,2.0));
 vec3 w=vec3(fbm(d*3.0),fbm(d*3.0+4.0),fbm(d*3.0+8.0));
 float cloud=fbm(d*5.0+w*2.0), dust=smoothstep(0.45,0.72,fbm(d*9.0+w*3.0+21.0));
 vec3 c=vec3(0.0018,0.0025,0.0055);
 c+=band*pow(cloud,2.6)*mix(vec3(0.10,0.12,0.20),vec3(0.22,0.13,0.12),smoothstep(0.35,0.7,w.x))*1.25;
 c*=1.0-dust*band*0.85;
 c+=vec3(0.035,0.018,0.06)*pow(fbm(d*2.0+w+33.0),4.0)*2.0;
 float st=hash3(floor(d*420.0)); c+=vec3(0.8,0.85,1.0)*smoothstep(0.9965-band*0.006,1.0,st)*0.22*(1.0-dust*0.7);
 gl_FragColor=vec4(c,1.0);
}`;

export const gradeShader = {
  uniforms: { tDiffuse: { value: null }, fade: { value: 1 }, frame: { value: 0 } },
  vertexShader: uvVert,
  fragmentShader: /* glsl */`
uniform sampler2D tDiffuse; uniform float fade; uniform float frame; varying vec2 vUv;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
 vec2 d=vUv-0.5; float r2=dot(d,d);
 vec3 c=vec3(texture2D(tDiffuse,vUv-d*r2*0.004).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv+d*r2*0.004).b);
 float l=dot(c,vec3(0.2126,0.7152,0.0722));
 c+=vec3(-0.006,0.002,0.016)*(1.0-l)*(1.0-l);          // cool shadows against warm sun
 c=mix(c,c*c*(3.0-2.0*c),0.14);                          // gentle contrast
 c*=1.0-r2*0.55;                                         // vignette
 c+=(h(gl_FragCoord.xy+mod(frame,97.0)*13.0)-0.5)*0.016; // fine grain, also dithers gradients
 gl_FragColor=vec4(c*fade,1.0);
}`,
};
