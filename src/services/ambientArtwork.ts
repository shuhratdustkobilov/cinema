// Limit the rendered ambient color, not the original artwork.
export function clampAmbientColor(hex:string):string {
  const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
  const light=(max+min)/2;
  const sat=d===0?0:d/(1-Math.abs(2*light-1));
  const hue=d===0?0:((max===r?(g-b)/d:max===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360;
  const neutral=sat<.05;
  const red=hue<25||hue>=345;
  const warm=hue>=25&&hue<=70;
  const green=hue>70&&hue<165;
  // Bone Lake reference: retain its red range; use similarly deep chroma for other hues.
  const teal=hue>=165&&hue<195;
  const blue=hue>=195&&hue<255;
  const maxL=neutral?.13:red?.16:warm?.12:green?.11:teal?.105:blue?.13:.13;
  const maxS=neutral?.05:red?.74:warm?.70:green?.65:teal?.70:blue?.65:.62;
  const minS=red?.51:warm?.60:green?.48:teal?.65:blue?.55:.48;
  const L=Math.min(maxL,Math.max(.08,light));
  const S=Math.min(maxS,sat>=.10?Math.max(minS,sat):sat);
  if(L===light&&S===sat)return hex;
  const C=(1-Math.abs(2*L-1))*S,X=C*(1-Math.abs((hue/60)%2-1)),m=L-C/2;
  const rgb=hue<60?[C,X,0]:hue<120?[X,C,0]:hue<180?[0,C,X]:hue<240?[0,X,C]:hue<300?[X,0,C]:[C,0,X];
  return "#"+rgb.map(v=>Math.round((v+m)*255).toString(16).padStart(2,"0")).join("");
}

export const analyzeAmbientArtwork = (url?:string, adaptive = false):Promise<string|null> => new Promise(resolve => {
      if (!url) { resolve(null); return; }
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onerror = () => resolve(null);
      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width=64; canvas.height=40;
          const ctx=canvas.getContext("2d");
          if (!ctx) { resolve(null); return; }
          if(adaptive){
            const vw=window.innerWidth;
            const shell=vw<768?vw-32:Math.min(vw*.84,1600,vw-32);
            const width=vw>=1024?shell*.76:shell;
            const height=Math.max(420,Math.min(vw*.30,540))+56;
            const scale=Math.max(width/image.naturalWidth,height/image.naturalHeight);
            const sw=width/scale,sh=height/scale;
            ctx.drawImage(image,(image.naturalWidth-sw)*.5,(image.naturalHeight-sh)*.2,sw,sh,0,0,64,40);
          }else ctx.drawImage(image,0,0,64,40);
          const pixels=ctx.getImageData(0,0,64,40).data;
          if(adaptive){
            type Lab={l:number;a:number;b:number};
            const linear=(v:number)=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
            const lab=(r:number,g:number,b:number):Lab=>{
              r=linear(r);g=linear(g);b=linear(b);
              const x=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),y=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),z=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
              return {l:.2104542553*x+.793617785*y-.0040720468*z,a:1.9779984951*x-2.428592205*y+.4505937099*z,b:.0259040371*x+.7827717662*y-.808675766*z};
            };
            const samples:{v:Lab;w:number;edge:number}[]=[];
            for(let y=0;y<40;y++)for(let x=0;x<64;x++){
              const i=(y*64+x)*4;
              if(pixels[i+3]<240)continue;
              const v=lab(pixels[i],pixels[i+1],pixels[i+2]);
              if(v.l<.12||v.l>.94)continue;
              const nx=x/63,ny=y/39;
              const edge=Math.max(0,1-Math.abs(nx-.22)/.22)*(1-.65*ny)+Math.max(0,1-Math.abs(ny-.80)/.20)*Math.min(1,nx/.44);
              const c=Math.hypot(v.a,v.b);
              samples.push({v,w:Math.min(1,(v.l-.12)/.15,(.94-v.l)/.12)*(.15+Math.min(c,.15)*8),edge});
            }
            if(samples.length<40){resolve(null);return;}
            const colored=samples.filter(s=>Math.hypot(s.v.a,s.v.b)>.025);
            const pool=colored.length>=Math.max(30,samples.length*.08)?colored:samples;
            const dist=(a:Lab,b:Lab)=>Math.hypot((a.l-b.l)*.35,a.a-b.a,a.b-b.b);
            const project=(v:Lab):Lab=>{
              const l=Math.max(.21,Math.min(.30,v.l*.65));
              const scale=l/v.l;
              return {l,a:v.a*scale,b:v.b*scale};
            };
            const targets=pool.map(s=>({v:project(s.v),w:s.w*(.6+2*s.edge)}));
            let best:Lab|undefined,score=Infinity;
            for(const s of pool){
              const v=project(s.v);
              let cost=0;
              for(const t of targets)cost+=t.w*dist(v,t.v);
              if(cost<score){score=cost;best=v;}
            }
            const total=targets.reduce((sum,t)=>sum+t.w,0);
            if(!best||!total||score/total>.065){resolve(null);return;}
            const {l:L,a:A,b:B}=best;
            const x=(L+.3963377774*A+.2158037573*B)**3,y=(L-.1055613458*A-.0638541728*B)**3,z=(L-.0894841775*A-1.291485548*B)**3;
            const rgb=[4.0767416621*x-3.3077115913*y+.2309699292*z,-1.2684380046*x+2.6097574011*y-.3413193965*z,-.0041960863*x-.7034186147*y+1.707614701*z];
            resolve("#"+rgb.map(v=>Math.round(255*Math.max(0,Math.min(1,v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055))).toString(16).padStart(2,"0")).join(""));return;
          }
          const bins=Array.from({length:36},()=>({a:0,b:0,w:0,l:0,c:0}));
          const linear=(v:number)=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;};
          let count=0, neutralSum=0, neutralCount=0, sampledChroma=0, sampledWeight=0;
          for(let i=0;i<pixels.length;i+=4){
            if(pixels[i+3]<128) continue;
            const r=linear(pixels[i]),g=linear(pixels[i+1]),b=linear(pixels[i+2]);
            const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
            const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
            const n=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
            const L=.2104542553*l+.793617785*m-.0040720468*n;
            const A=1.9779984951*l-2.428592205*m+.4505937099*n;
            const B=.0259040371*l+.7827717662*m-.808675766*n;
            const C=Math.hypot(A,B);
            if(L>=.08&&L<=.95){neutralSum+=L;neutralCount++;}
            if(L>=.16&&L<=.92){sampledChroma+=C;sampledWeight++;}
            if(L<.16||L>.92||C<.025) continue;
            count++;
            const h=(Math.atan2(B,A)*180/Math.PI+360)%360;
            const bin=bins[Math.floor(h/10)];
            // Weight the visible transition zones, while retaining the full artwork palette.
            const x=(i/4)%64/63, y=Math.floor(i/4/64)/39;
            const left=Math.max(0,1-Math.abs(x-.30)/.30);
            const bottom=Math.max(0,1-Math.abs(y-.82)/.18);
            const edgeWeight=adaptive?1+2.2*left+1.5*bottom:1;
            const w=Math.min(C,.16)*edgeWeight;
            bin.a+=A*w;bin.b+=B*w;bin.w+=w;bin.l+=L*w;bin.c+=C*w;
          }
          if(count<64){
            if(!neutralCount){resolve(null);return;}
            const L=Math.max(.15,Math.min(.29,neutralSum/neutralCount*.48));
            const v=L**3;
            const hex=Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055)).toString(16).padStart(2,"0");
            resolve(clampAmbientColor("#"+hex.repeat(3)));return;
          }
          const best=bins.sort((a,b)=>b.w-a.w)[0];
          const h=Math.atan2(best.b,best.a);
          const naturalChroma=sampledWeight?sampledChroma/sampledWeight:0;
          const restrained=adaptive&&naturalChroma<.045&&best.c/best.w<.075;
          const L=adaptive?Math.max(.24,Math.min(.43,best.l/best.w*.72)):.24,C=adaptive?Math.max(.035,Math.min(.12,best.c/best.w*.65)):.045,A=C*Math.cos(h),B=C*Math.sin(h);
          const l=(L+.3963377774*A+.2158037573*B)**3;
          const m=(L-.1055613458*A-.0638541728*B)**3;
          const n=(L-.0894841775*A-1.291485548*B)**3;
          const rgb=[4.0767416621*l-3.3077115913*m+.2309699292*n,-1.2684380046*l+2.6097574011*m-.3413193965*n,-.0041960863*l-.7034186147*m+1.707614701*n];
          const hex="#"+rgb.map(v=>Math.round(255*Math.max(0,Math.min(1,v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055))).toString(16).padStart(2,"0")).join("");
          const color=clampAmbientColor(hex);
          if(restrained){
            const channels=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
            const mid=(Math.max(...channels)+Math.min(...channels))/2;
            const strength=.35+.65*Math.max(0,Math.min(1,(naturalChroma-.02)/.025));
            resolve("#"+channels.map(v=>Math.round(Math.min(255,(mid+(v-mid)*strength)*.88)).toString(16).padStart(2,"0")).join(""));
          }else resolve(color);
        } catch { resolve(null); }
      };
      image.src=url.startsWith("/") ? "https://image.tmdb.org/t/p/w342"+url : url.replace(/\/t\/p\/(original|w1280|w780)\//,"/t/p/w342/");
    });
