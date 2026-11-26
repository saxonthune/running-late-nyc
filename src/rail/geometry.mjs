import {distance} from "../navigation/street.mjs";
const cache = new WeakMap();
export function railGeometry(rail,train,from,to) {
  const pattern=train.pattern, shape=rail.shapes[train.shapeId];
  const fallback=()=>pattern.filter(row=>row[1]>=from && row[1]<=to).map(row=>rail.stops[row[0]].point);
  if (!shape) return fallback();
  if (!cache.has(pattern)) cache.set(pattern,new Map());
  const shapes=cache.get(pattern);
  if (!shapes.has(train.shapeId)) {
    const indices=new Map();
    let first=0;
    for (const [id,sequence] of pattern) {
      let best=first, meters=Infinity;
      for (let i=first;i<shape.length;i++) {
        const d=distance(shape[i],rail.stops[id].point);
        if (d<meters) {best=i;meters=d;}
        if (d<3) break;
      }
      indices.set(sequence,best);first=best;
    }
    shapes.set(train.shapeId,indices);
  }
  const indices=shapes.get(train.shapeId);
  const line=shape.slice(indices.get(from),indices.get(to)+1);
  return line.length>=2 ? line : fallback();
}
