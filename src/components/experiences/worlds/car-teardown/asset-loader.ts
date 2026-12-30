import { loadVehicle } from '~/components/experiences/automotive/load'
import { carAssetUrl, CAR_ASSET_BYTES, type AssetProgress } from './asset-config'

export function loadCarAsset(
 file:string, phase:AssetProgress['phase'], progress:(state:AssetProgress)=>void
) {
 return loadVehicle(carAssetUrl(file),carAssetUrl('decoders/draco/gltf/'),(loaded,total)=>{
  progress({phase,loaded,total:total||CAR_ASSET_BYTES[file]||0,ready:false})
 })
}
