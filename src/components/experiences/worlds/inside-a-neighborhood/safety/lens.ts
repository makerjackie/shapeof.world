import type { Journey } from '../journey'
import type { Frame } from '../plan'
import type { Lens } from '../views'

/** Stay on the same three service endpoints as the route highlight. */
export function safetyLens(j:Journey,v:Frame):Lens|undefined {
  const p=j.layout.p
  switch(v.focus){
    case 'alarm':return {
      at:[p.alarm[0],p.alarm[1]+.011,p.alarm[2]],from:[.21,-1.51,1],width:.136,height:.123,fov:30,
    }
    case 'sprinkler':return {
      at:[p.sprinkler[0],p.sprinkler[1]-.002,p.sprinkler[2]],from:[.48,.399,1],width:.096,height:.086,fov:30,
    }
    case 'alarmPanel':return {
      at:p.alarmPanel,from:[.41,.19,1],width:.686,height:.51,fov:31,
    }
  }
}
