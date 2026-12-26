// Share the five samples per side with the page color. Average narrow patches
// in the existing 64 x 40 thumbnail, avoiding a second canvas or image fetch.
type Edge = { gradient: string; highContrast: boolean };
export type EdgeColors = { left: Edge; right: Edge; base: string };

function brightness(rgb: number[]) {
  return .213 * rgb[0] + .715 * rgb[1] + .072 * rgb[2];
}

function sampleEdges(pixels: ImageData): EdgeColors {
  const {data, width, height} = pixels;
  const mean = [0, 0, 0];
  const stops = [0, 25, 50, 75, 100];

  function sample(x: number): Edge {
    const levels: number[] = [];
    const colors = stops.map(stop => {
      const center = Math.round((height - 1) * stop / 100);
      const start = Math.max(0, center - 3);
      const end = Math.min(height - 1, center + 3);
      const rgb = [0, 1, 2].map(channel => {
        let sum = 0;
        for (let y = start; y <= end; y++) {
          sum += data[(y * width + x) * 4 + channel];
        }
        const value = sum / (end - start + 1);
        mean[channel] += value / (2 * stops.length);
        return Math.round(value);
      });
      levels.push(brightness(rgb));
      return `rgb(${rgb.join(" ")}) ${stop}%`;
    });
    return {
      gradient: `linear-gradient(to bottom, ${colors.join(", ")})`,
      // When light and dark patches meet, five colors alone cannot match
      // the detail at the join. Let the texture fade more gradually.
      highContrast: Math.max(...levels) - Math.min(...levels) > 75,
    };
  }

  const left = sample(0);
  const right = sample(width - 1);
  // Keep black borders dark and preserve the hue of brighter edges, while
  // limiting their brightness behind the white catalog labels.
  const scale = 44 / Math.max(44, brightness(mean));
  const base = `rgb(${mean.map(value => Math.round(value * scale)).join(" ")})`;
  return {left, right, base};
}

export const analyzeAmbientArtwork = (url?:string, onEdges?: (edges: EdgeColors) => void):Promise<string|null> => new Promise(resolve => {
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
          const thumbnail = ctx.getImageData(0, 0, canvas.width, canvas.height);
          if (onEdges) onEdges(sampleEdges(thumbnail));
          const pixels = thumbnail.data;
          const bins=Array.from({length:36},()=>({a:0,b:0,w:0}));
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
            const w=Math.min(C,.16);
            bin.a+=A*w;bin.b+=B*w;bin.w+=w;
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
          const L=.24,C=.045,A=C*Math.cos(h),B=C*Math.sin(h);
          const l=(L+.3963377774*A+.2158037573*B)**3;
          const m=(L-.1055613458*A-.0638541728*B)**3;
          const n=(L-.0894841775*A-1.291485548*B)**3;
          const rgb=[4.0767416621*l-3.3077115913*m+.2309699292*n,-1.2684380046*l+2.6097574011*m-.3413193965*n,-.0041960863*l-.7034186147*m+1.707614701*n];
          resolve("#"+rgb.map(v=>Math.round(255*Math.max(0,Math.min(1,v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055))).toString(16).padStart(2,"0")).join(""));
        } catch { resolve(null); }
      };
      image.src=url.startsWith("/") ? "https://image.tmdb.org/t/p/w342"+url : url.replace(/\/t\/p\/(original|w1280|w780)\//,"/t/p/w342/");
    });
