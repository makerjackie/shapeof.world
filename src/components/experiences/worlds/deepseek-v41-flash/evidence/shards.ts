import type { MatrixRow } from './matrices'
import digest from './shards.json'

/** Look up names supplied by the verified station ledger only. A boundary
 * lookup locates an existing name, it does not validate arbitrary text.
 * All generated names use ASCII. See shards.py and matrices.test.ts. */
const ranges=digest.starts as [string,number,number][]
export function indexedShard(name:string){
  let lo=0,hi=ranges.length
  while(lo+1<hi){
    const m=(lo+hi)>>1
    if(ranges[m][0]<=name)lo=m
    else hi=m
  }
  const id=ranges[lo][1]
  const file='model-'+String(id).padStart(5,'0')+'-of-'+String(digest.files).padStart(5,'0')+'.safetensors'
  return {file,id,count:digest.counts[id-1],total:digest.files}
}

/** Expand a single concrete tensor from a family such as draft layer ×
 * expert number, without sending 96,085 strings to the client. */
export function locateCopy(row:MatrixRow,copy:number){
  if(!Number.isInteger(copy)||copy<0||copy>=row.copies)throw RangeError('tensor copy')
  function pick(key:string){
    let stride=row.copies
    const name=key.replace(/\[0\.\.(\d+)\]/g,(_,end)=>{
      const size=1+Number(end)
      stride/=size
      return String(Math.floor(copy/stride)%size)
    })
    return {...indexedShard(name),name}
  }
  return {weight:pick(row.key),scale:row.scaleKey?pick(row.scaleKey):null}
}
