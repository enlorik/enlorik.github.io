import {prepareLens,lensResult} from './lens-state.mjs?v=58';
import {sampleOpticalRay,rimLighting} from './optical-profile.mjs?v=58';
import {createRayCache,rayAt} from './ray-cache.mjs?v=58';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
function render(frame,rect,shape,options={},cache=null){
 const state=prepareLens(frame,rect,shape,options);
 const {w,h,cssWidth,cssHeight,outputScaleX,outputScaleY,coverageScale,integerRaster,recipe,opaque,ray,bevel,blur,thickness,sample,dark,tint,lightX,lightY,reflection,coherent,contrast,neededTint,surfaceTint,ambient}=state;
 const map=cache?.get(state);
 const pixels=new Uint8ClampedArray(w*h*4);
 let minimum=21;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const localX=(x+.5)/outputScaleX,localY=(y+.5)/outputScaleY;
  const q=map?rayAt(map,y*w+x):sampleOpticalRay(shape,localX-cssWidth/2,localY-cssHeight/2,ray);
  if(q.d*coverageScale>=.5)continue;
  const sx=rect.x+(integerRaster?x:localX)+q.dx,sy=rect.y+(integerRaster?y:localY)+q.dy;
  let rgb=sample(sx,sy);
  if(blur&&!opaque){let br=rgb[0],bg=rgb[1],bb=rgb[2];const s1=sample(sx+blur,sy),s2=sample(sx-blur,sy),s3=sample(sx,sy+blur),s4=sample(sx,sy-blur);rgb[0]=(br+s1[0]+s2[0]+s3[0]+s4[0])/5;rgb[1]=(bg+s1[1]+s2[1]+s3[1]+s4[1])/5;rgb[2]=(bb+s1[2]+s2[2]+s3[2]+s4[2])/5;}
  const opacity=coherent?neededTint(rgb,surfaceTint):surfaceTint;
  rgb[0]=mix(rgb[0],tint[0],opacity);rgb[1]=mix(rgb[1],tint[1],opacity);rgb[2]=mix(rgb[2],tint[2],opacity);
  if(!opaque&&recipe.rimProfile==='legacy'){
   const lit=clamp(lightX*q.nx+lightY*q.ny+.15),opposite=clamp(-lightX*q.nx-lightY*q.ny);
   const rim=Math.exp(-.5*((q.d+.65)/.55)**2),inner=Math.exp(-.5*((q.d+2.2)/.72)**2);
   const spec=clamp((.15+.72*lit)*rim*(.7+q.fresnel)*reflection);
   for(let c=0;c<3;c++)rgb[c]=mix(mix(rgb[c],dark?ambient[c]*.32:ambient[c]*.62,inner*opposite*.30*reflection),255,spec);
  }else if(!opaque){
   const {spec,shade}=rimLighting(q.d,q.nx,q.ny,thickness,lightX,lightY,q.fresnel,reflection);
   if(spec||shade){rgb[0]=mix(rgb[0]*(1-shade),255,spec);rgb[1]=mix(rgb[1]*(1-shade),255,spec);rgb[2]=mix(rgb[2]*(1-shade),255,spec);}
  }
  if(q.d < -bevel){let lo=0,hi=1;const inkL=.2126*ink[0]+.7152*ink[1]+.0722*ink[2];if(!coherent&&contrast(rgb)<4.6){for(let i=0;i<9;i++){const m=(lo+hi)/2,r=mix(rgb[0],tint[0],m),g=mix(rgb[1],tint[1],m),b=mix(rgb[2],tint[2],m);const a=.2126*r+.7152*g+.0722*b;const cr=(Math.max(a,inkL)+.05)/(Math.min(a,inkL)+.05);if(cr>=4.6)hi=m;else lo=m;}rgb[0]=mix(rgb[0],tint[0],hi);rgb[1]=mix(rgb[1],tint[1],hi);rgb[2]=mix(rgb[2],tint[2],hi);}const mr=Math.round(rgb[0]),mg=Math.round(rgb[1]),mb=Math.round(rgb[2]);const ml=.2126*mr+.7152*mg+.0722*mb;minimum=Math.min(minimum,(Math.max(ml,inkL)+.05)/(Math.min(ml,inkL)+.05));}
  const k=(y*w+x)*4;pixels[k]=rgb[0];pixels[k+1]=rgb[1];pixels[k+2]=rgb[2];pixels[k+3]=255*smooth(.5-q.d*coverageScale);
 }
 return lensResult(state,pixels,minimum);
}

export function renderLens(frame,rect,shape,options={}){return render(frame,rect,shape,options);}

// Synchronous owned-scene backend; no DOM reads, writes or retained resources.
export const cpuSceneBackend=Object.freeze({render:renderLens});

// The owner opts in and disposes this bounded cache; the stateless reference
// and WebGL backend remain unchanged.
export function createCachedCpuBackend(options){
 const cache=createRayCache(options);
 return {render:(frame,rect,shape,options)=>render(frame,rect,shape,options,cache),getStats:cache.stats,dispose:cache.dispose};
}
