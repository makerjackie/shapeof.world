import {createScopedRuntime} from '@scope/runtime.ts'
import {createWorldTranslator} from '@scope/translation.ts'
import {mount} from '@tg/runtime.js'
import styleText from '@tg/styles/stage.css?raw'
import html from '@tg/stage.html?raw'
import english from '@tg/content.en.json'
import {station,observe} from '@platform'

const host=document.getElementById('station'),shadow=host.attachShadow({mode:'open'})
const body=document.createElement('div'),style=document.createElement('style')
const {en,start={},css='',init}=station(shadow,host)
const t=createWorldTranslator(en?'en':'zh',english)
style.textContent=t(styleText)+css
body.className='world-document'
body.lang=en?'en':'zh-CN'
body.innerHTML=t(html)
shadow.replaceChildren(style,body)
init?.(body)
const scope=createScopedRuntime(shadow,body,t)
mount(scope.environment,{start,...observe(shadow,host,body)})
