// The site opens the cited publication. The Toy supplies its own implementation
// that displays the same source's bibliographic details without navigation.
export function cite(el,url,label){
 if(label)el.textContent=label+' ↗'
 el.href=url
 el.target='_blank'
 el.rel='noopener noreferrer'
}
export function readSource(url){
 window.open(url,'_blank','noopener,noreferrer')
}
export function credit(title,url,cls=''){
 return '<a class="'+cls+'" target="_blank" rel="noopener noreferrer" href="'+url+'">'+title+' ↗</a>'
}
