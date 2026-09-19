import local from '../content/artwork-map.json';
import type {Track} from './sanyu';
export function artworkURLs(track:Track){
 const bundled=(local as Record<string,string>)[track.id];
 if(bundled)return [bundled];
 try{const original=new URL(track.artwork);if(original.protocol!=='https:')return [];return [original.href,...track.artworkMirrors.slice(0,1).filter(h=>h.startsWith('https://')).map(h=>h+original.pathname)];}catch{return [];}
}
