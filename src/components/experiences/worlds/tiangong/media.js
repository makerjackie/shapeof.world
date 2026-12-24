// Large files are kept in R2 under an immutable version. See SOURCE.md.
const cabinAsset=/^(?:room[0-6]\.(?:webp|uv\.gz)|(?:look|detail)[0-3]\.webp)$/
// Keep both complete prefixes visible to the asset mirror's build scan.
export const mediaPath=name=>(cabinAsset.test(name)?'/assets/tiangong/v3/':'/assets/tiangong/v2/')+name

// Embedded builds can unpack a texture on demand. Album images stay as
// ordinary image URLs on both platforms.
export const texturePath=async name=>mediaPath(name)
