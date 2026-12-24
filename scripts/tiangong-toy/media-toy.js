// Load the same media bytes as the site. A classic script also works
// from a local extracted folder where fetch(file:) is unavailable.
import files from 'virtual:station-media'
const inflight=new Map()
const urls=new Map()
export const mediaPath=name=>'media/'+name

function unpack(b64,mime){
 let data
 if(Uint8Array.fromBase64)data=Uint8Array.fromBase64(b64)
 else{
  const bin=atob(b64)
  data=new Uint8Array(bin.length)
  for(let i=0;i<data.length;i++)data[i]=bin.charCodeAt(i)
 }
 return URL.createObjectURL(new Blob([data],{type:mime}))
}
function chunk(file){
 if(inflight.has(file))return inflight.get(file)
 const request=new Promise((done,fail)=>{
  const node=document.createElement('script')
  node.src=mediaPath(file)
  const clean=()=>{node.payload=null;node.remove()}
  node.onload=()=>{
   try{
    for(const [name,encoded] of Object.entries(node.payload)){
     if(files[name]!==file)throw Error('Mismatched texture')
     if(!urls.has(name))urls.set(name,unpack(encoded,name.endsWith('.webp')?'image/webp':'application/octet-stream'))
    }
    done()
   }catch(error){fail(error)}finally{clean()}
  }
  node.onerror=()=>{clean();fail(Error('Texture unavailable'))}
  document.head.appendChild(node)
 }).finally(()=>inflight.delete(file))
 inflight.set(file,request)
 return request
}
export async function texturePath(name){
 if(!files[name])throw Error('Unknown texture '+name)
 if(!urls.has(name))await chunk(files[name])
 if(!urls.has(name))throw Error('Missing texture '+name)
 return urls.get(name)
}
