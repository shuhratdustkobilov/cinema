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
          ctx.drawImage(image,0,0,64,40);
          const pixels=ctx.getImageData(0,0,64,40).data;
          const bins=Array.from({length:36},()=>({a:0,b:0,w:0,l:0,c:0}));
          const linear=(v:number)=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;};
          let count=0, neutralSum=0, neutralCount=0;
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
            if(L<.16||L>.92||C<.025) continue;
            count++;
            const h=(Math.atan2(B,A)*180/Math.PI+360)%360;
            const bin=bins[Math.floor(h/10)];
            const x=(i/4)%64;
            const y=Math.floor(i/4/64);
            const edgeWeight=adaptive ? 1+2*(1-x/63)**2+1.5*(y/39)**3 : 1;
            const w=Math.min(C,.22)*edgeWeight;
            const weight=adaptive?w:Math.min(C,.16);
            bin.a+=A*weight;bin.b+=B*weight;bin.w+=weight;bin.l+=L*weight;bin.c+=C*weight;
          }
          if(count<64){
            if(!neutralCount){resolve(null);return;}
            const L=Math.max(.15,Math.min(.29,neutralSum/neutralCount*.48));
            const v=L**3;
            const hex=Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055)).toString(16).padStart(2,"0");
            resolve("#"+hex.repeat(3));return;
          }
          const best=bins.sort((a,b)=>b.w-a.w)[0];
          const h=Math.atan2(best.b,best.a);
          const L=adaptive?Math.max(.18,Math.min(.38,best.l/best.w*.55)):.24;
          let C=adaptive?Math.min(.19,best.c/best.w*.85):.045;
          const toRgb=(chroma:number)=>{
          const A=chroma*Math.cos(h),B=chroma*Math.sin(h);
          const l=(L+.3963377774*A+.2158037573*B)**3;
          const m=(L-.1055613458*A-.0638541728*B)**3;
          const n=(L-.0894841775*A-1.291485548*B)**3;
          return [4.0767416621*l-3.3077115913*m+.2309699292*n,-1.2684380046*l+2.6097574011*m-.3413193965*n,-.0041960863*l-.7034186147*m+1.707614701*n];
          };
          let rgb=toRgb(C);
          if(adaptive){ for(let j=0;j<32&&rgb.some(v=>v<0||v>1);j++){C*=.94;rgb=toRgb(C);} }
          resolve("#"+rgb.map(v=>Math.round(255*Math.max(0,Math.min(1,v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055))).toString(16).padStart(2,"0")).join(""));
        } catch { resolve(null); }
      };
      image.src=url.startsWith("/") ? "https://image.tmdb.org/t/p/w342"+url : url.replace(/\/t\/p\/(original|w1280|w780)\//,"/t/p/w342/");
    });
