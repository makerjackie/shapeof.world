import * as T from 'three'
import {describe, expect, it} from 'vitest'
import {createDrive, type DrivePose} from './edrive'
import {
	AXLE, COUNTER, FINAL, FINAL_LINE, FIRST, FIRST_LINE, MOTOR, POLE_PAIRS, RATIO, SLOT_COUNT,
	electricalPhase, fieldGain, gearProfile, phaseCurrent, toothPhase,
} from './edrive-kinematics'

describe('Rear e-axle', () => {
	it('mates both involute pairs at the specified centre distances across the entire helix', () => {
		for (const [stage,line,axis] of [[FIRST,FIRST_LINE,MOTOR],[FINAL,FINAL_LINE,AXLE]] as const) {
			const driver=gearProfile(stage,true), driven=gearProfile(stage,false)
			const pitchDistance=Math.hypot(COUNTER.x-axis.x,COUNTER.y-axis.y)
			expect(driver.pitch+driven.pitch).toBeCloseTo(pitchDistance,11)
			expect(driver.tip+driven.root).toBeLessThan(pitchDistance)
			expect(driver.root+driven.tip).toBeLessThan(pitchDistance)
			for (const gear of [driver,driven]) {
				expect(gear.halfAngle(gear.tip)).toBeLessThan(gear.halfAngle(gear.pitch))
				expect(2*gear.pitch*gear.halfAngle(gear.pitch)).toBeCloseTo(Math.PI*stage.transverse/2-.1,11)
			}
			for (const offset of [-.5,0,.5]) for (const angle of [0,.735,16.789]) {
				const z=stage.width*offset
				const a=toothPhase(line,stage,true)+driver.twist(z)+angle
				const b=toothPhase(line,stage,false)+driven.twist(z)-angle*driver.teeth/driven.teeth
				const phase=(line-a)*driver.teeth + (line+Math.PI-b)*driven.teeth
				expect(phase).toBeCloseTo(Math.PI,10)
			}
		}
	})

	it('balances the three phases and reverses quadrature current in recovery', () => {
		expect(SLOT_COUNT/(2*POLE_PAIRS*3)).toBe(2)
		for (const angle of [.1,1,2.2,4.1,5.3]) {
			const drive=electricalPhase(angle,120), regen=electricalPhase(angle,-120)
			const currents=[0,1,2].map(leg=>phaseCurrent(drive,leg))
			expect(currents[0]+currents[1]+currents[2]).toBeCloseTo(0,10)
			for (const leg of [0,1,2]) expect(phaseCurrent(regen,leg)).toBeCloseTo(-currents[leg],10)
			expect(currents[0]).toBeCloseTo(-Math.sin(POLE_PAIRS*angle),10)
		}
	})

	it('keeps the visual gain symmetrical, bounded and dark at zero current', () => {
		expect(fieldGain(0)).toBe(0)
		expect(fieldGain(8)).toBeGreaterThan(.6)
		expect(fieldGain(8)).toBe(fieldGain(-8))
		expect(fieldGain(8)).toBeLessThan(fieldGain(80))
		expect(fieldGain(80)).toBeLessThan(fieldGain(340))
		expect(fieldGain(500)).toBeLessThanOrEqual(1)
	})

	it('fits under the cargo floor, opens along the shaft and reassembles without angle drift', () => {
		const {root,update}=createDrive()
		const pose: DrivePose={wheelAngle:.81,motorAngle:.81*RATIO,power:38,torque:94,heat:.15,field:1,cut:0,open:0,split:0}
		const visibleBounds=()=>{
			root.updateMatrixWorld(true)
			const bounds=new T.Box3()
			root.traverseVisible(node=>{
				if (!(node instanceof T.Mesh)) return
				bounds.union(new T.Box3().setFromObject(node))
			})
			return bounds
		}
		update(pose)
		const initial=visibleBounds()
		expect(initial.max.y).toBeLessThan(.55)
		expect(initial.min.y).toBeGreaterThan(.14)
		expect(initial.min.z).toBeCloseTo(-.795,3)
		expect(initial.max.z).toBeCloseTo(.795,3)
		update({...pose,cut:1,open:1,split:1})
		const flux=root.getObjectByName('Stator field · fundamental only')!
		expect(flux.visible).toBe(false)
		const rotor=root.getObjectByName('Eight-pole permanent magnet rotor')!
		const counter=root.getObjectByName('Countershaft · 60 + 20')!
		const final=root.getObjectByName('Final drive · 60')!
		expect(rotor.getWorldPosition(new T.Vector3()).z).toBeCloseTo(.355,7)
		expect(rotor.rotation.z).toBeCloseTo(pose.motorAngle,9)
		expect(counter.rotation.z).toBeCloseTo(-pose.motorAngle/3,9)
		expect(final.rotation.z).toBeCloseTo(pose.wheelAngle,9)
		expect(visibleBounds().max.y).toBeGreaterThan(.9)
		root.traverse(node=>{
			if (!(node instanceof T.Mesh)) return
			for (const attr of ['position','normal']) {
				expect(node.geometry.getAttribute(attr).array.every(Number.isFinite)).toBe(true)
			}
		})
		const gauge=root.getObjectByName('Air gap · section gauge')!
		expect(gauge.visible).toBe(false)
		update({...pose,cut:1,measureGap:true,torque:8})
		expect(gauge.visible).toBe(true)
		expect(flux.visible).toBe(true)
		expect(flux.rotation.z).toBeCloseTo(pose.motorAngle+Math.PI/8,10)
		update({...pose,cut:1,torque:-8})
		expect(gauge.visible).toBe(false)
		expect(flux.rotation.z).toBeCloseTo(pose.motorAngle-Math.PI/8,10)
		update({...pose,cut:1,torque:0})
		expect(flux.visible).toBe(false)
		update(pose)
		const closed=visibleBounds()
		expect(closed.min.distanceTo(initial.min)+closed.max.distanceTo(initial.max)).toBeLessThan(1e-8)
		expect(rotor.getWorldPosition(new T.Vector3()).z).toBeCloseTo(.02,7)
		const internals=[rotor,counter,final,root.getObjectByName('DC link, three half bridges and gate drivers')!]
		root.traverseVisible(node=>expect(internals.includes(node)).toBe(false))
	})
})
