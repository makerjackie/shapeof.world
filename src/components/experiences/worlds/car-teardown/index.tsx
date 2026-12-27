import type {ExperienceControls} from '~/components/ExperienceShell'
import {CarTeardown} from './CarTeardown'

export {CarTeardown}
export function worldRenderer({controls}: {controls: ExperienceControls}) {
	return <CarTeardown controls={controls} />
}
