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

export const analyzeAmbientArtwork = (url?:string, adaptive = false, geometry?:{heightOffset:number;yOffset:number;focus:number}):Promise<string|null> => new Promise(resolve => {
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
          ctx.drawImage(image,0,0,64,40);
          const pixels=ctx.getImageData(0,0,64,40).data;
          if(adaptive){
            // Sample the visible cover crop at the left/bottom transition intersection.
            const vw=window.innerWidth;
            const shell=vw<768?vw-32:Math.min(vw*.84,1600,vw-32);
            const width=vw>=1024?shell*.76:shell;
            const height=Math.max(420,Math.min(vw*.30,540))+56+(geometry?.heightOffset||0);
            const scale=Math.max(width/image.naturalWidth,height/image.naturalHeight);
            const sw=width/scale,sh=height/scale;
            ctx.drawImage(image,(image.naturalWidth-sw)*.5,Math.max(0,Math.min(image.naturalHeight-sh,(image.naturalHeight-sh)*(geometry?.focus??.2)-(geometry?.yOffset||0)/scale)),sw,sh,0,0,64,40);
            const crop=ctx.getImageData(0,0,64,40).data;
            const samples:number[][]=[];
            for(let y=22;y<36;y++)for(let x=14;x<25;x++){
              const i=(y*64+x)*4;
              if(crop[i+3]>=240)samples.push([crop[i],crop[i+1],crop[i+2]]);
            }
            if(!samples.length){resolve(null);return;}
            const median=[0,1,2].map(c=>samples.map(v=>v[c]).sort((a,b)=>a-b)[Math.floor(samples.length/2)]);
            const distance=(v:number[])=>v.reduce((sum,n,c)=>sum+(n-median[c])**2,0);
            samples.sort((a,b)=>distance(a)-distance(b));
            // Preserve the sampled hue while adapting brightness and color depth.
            // A maximum channel of 80 keeps white and muted text readable.
            const selected=samples[0];
            const peak=Math.max(...selected), floor=Math.min(...selected);
            const saturation=peak>0?(peak-floor)/peak:0;
            // Leave already deep colors untouched. Compress brighter, muted
            // samples more strongly, without inventing chroma in neutral art.
            const muted=1-Math.min(1,saturation/.65);
            const excess=Math.max(0,Math.min(1,(peak-80)/100));
            const ceiling=80-30*muted*excess;
            const factor=Math.min(1,ceiling/Math.max(1,peak));
            const depth=1+.18*muted*excess*Math.min(1,saturation/.15);
            const baseline=selected.map(v=>Math.round(Math.max(0,(peak-(peak-v)*depth)*factor)));
            const hex=(rgb:number[])=>"#"+rgb.map(v=>Math.round(v).toString(16).padStart(2,"0")).join("");
            const high=Math.max(...baseline), low=Math.min(...baseline);
            const light=(high+low)/510;
            const sat=high===low?0:(high-low)/(255-Math.abs(high+low-255));
            // Validate a narrow transition sample against the full visible artwork.
            // Count area rather than saturation, so small vivid objects cannot win.
            const hueOf=(rgb:number[])=>{
              const [r,g,b]=rgb,hi=Math.max(...rgb),lo=Math.min(...rgb),d=hi-lo;
              return d<1?0:((hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360;
            };
            const hueDistance=(a:number,b:number)=>Math.min(Math.abs(a-b),360-Math.abs(a-b));
            const palette=Array.from({length:24},()=>[] as number[][]);
            let visible=0;
            for(let i=0;i<crop.length;i+=4){
              if(crop[i+3]<240)continue;
              visible++;
              const rgb=[crop[i],crop[i+1],crop[i+2]],hi=Math.max(...rgb),lo=Math.min(...rgb);
              if(hi<20||hi>245||hi-lo<10||(hi-lo)/hi<.14)continue;
              palette[Math.floor(hueOf(rgb)/15)].push(rgb);
            }
            const neighborhoods=palette.map((_,i)=>[...palette[(i+23)%24],...palette[i],...palette[(i+1)%24]]);
            const dominant=neighborhoods.reduce((a,b)=>b.length>a.length?b:a,[] as number[][]);
            const localHue=hueOf(selected);
            const support=palette.flat().filter(rgb=>hueDistance(hueOf(rgb),localHue)<=30).length;
            // Preserve supported edge hues and dark neutral artwork. Override only
            // when a different hue covers a substantial, clearly larger area.
            if(visible&&saturation>=.14&&dominant.length>=visible*.28&&support<visible*.16&&dominant.length>support*2.2){
              const center=[0,1,2].map(c=>dominant.map(v=>v[c]).sort((a,b)=>a-b)[Math.floor(dominant.length/2)]);
              const dist=(v:number[])=>v.reduce((sum,n,c)=>sum+(n-center[c])**2,0);
              const natural=dominant.sort((a,b)=>dist(a)-dist(b))[0];
              if(hueDistance(hueOf(natural),localHue)>45){
                const max=Math.max(...natural);
                const factor=Math.min(1,48/Math.max(1,max));
                resolve(hex(natural.map(v=>v*factor)));return;
              }
            }
            // Only intervene for lifted, muted tones or effectively black backgrounds.
            const black=high<=5;
            const washed=light>.18 || (light>.115 && sat<.38);
            if(!black&&!washed){resolve(hex(baseline));return;}
            const groups=Array.from({length:24},()=>({weight:0,values:[] as number[][]}));
            let total=0;
            for(let y=0;y<40;y++)for(let x=0;x<64;x++){
              const left=x<20, bottom=y>=32;
              if(!left&&!bottom)continue;
              const i=(y*64+x)*4;
              if(crop[i+3]<240)continue;
              const rgb=[crop[i],crop[i+1],crop[i+2]];
              const hi=Math.max(...rgb),lo=Math.min(...rgb),d=hi-lo;
              const w=(left?.7/800:0)+(bottom?.3/512:0);
              total+=w;
              if(hi<18||hi>220||d<12||d/hi<.25)continue;
              const [r,g,b]=rgb;
              const h=((hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360;
              const group=groups[Math.floor(h/15)];
              group.weight+=w;group.values.push(rgb);
            }
            const best=groups.sort((a,b)=>b.weight-a.weight)[0];
            if(best.weight>=total*.15&&best.values.length>=12){
              const center=[0,1,2].map(c=>best.values.map(v=>v[c]).sort((a,b)=>a-b)[Math.floor(best.values.length/2)]);
              const dist=(v:number[])=>v.reduce((s,n,c)=>s+(n-center[c])**2,0);
              const natural=best.values.sort((a,b)=>dist(a)-dist(b))[0];
              const max=Math.max(...natural),min=Math.min(...natural);
              const cap=(max-min)/max>.65?76:48;
              const scale=Math.min(1,cap/max);
              resolve(hex(natural.map(v=>v*scale)));return;
            }
            // No credible chromatic edge: retain black or deepen the existing hue.
            resolve(hex(black?baseline:baseline.map(v=>v*Math.min(1,32/Math.max(1,high)))));return;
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

// Soften only the rendered surface; artwork selection and cached samples stay intact.
export function softenAmbientSurface(hex: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const linear = (v: number) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const [r,g,b] = [1,3,5].map(i => linear(parseInt(hex.slice(i,i+2),16)/255));
  const l = Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m = Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const n = Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  const L = .2104542553*l+.793617785*m-.0040720468*n;
  const A = 1.9779984951*l-2.428592205*m+.4505937099*n;
  const B = .0259040371*l+.7827717662*m-.808675766*n;
  const C = Math.hypot(A,B);
  if (C < .008 && L < .13) return "#181818";
  const strength = C <= .035 ? 1 : Math.min(1, (.035 + (C-.035)*.30)/C);
  const balancedL = Math.max(.205, L);
  const x = A*strength, y = B*strength;
  const u = (balancedL+.3963377774*x+.2158037573*y)**3;
  const v = (balancedL-.1055613458*x-.0638541728*y)**3;
  const w = (balancedL-.0894841775*x-1.291485548*y)**3;
  const rgb = [4.0767416621*u-3.3077115913*v+.2309699292*w,-1.2684380046*u+2.6097574011*v-.3413193965*w,-.0041960863*u-.7034186147*v+1.707614701*w].map(z=>Math.max(0,Math.min(1,z)));
  // Keep the existing muted synopsis readable (7:1 against a flat surface).
  const textY = [.2126,.7152,.0722].reduce((sum,k,i)=>sum+k*linear([199,191,187][i]/255),0);
  const surfaceY = .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  const factor = Math.min(1,((textY+.05)/7-.05)/Math.max(surfaceY,1e-9));
  if (strength === 1 && factor === 1 && balancedL === L) return hex;
  return "#"+rgb.map(z=>{z*=factor;return Math.round(255*(z<=.0031308?12.92*z:1.055*z**(1/2.4)-.055)).toString(16).padStart(2,"0");}).join("");
}

